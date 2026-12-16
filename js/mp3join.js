// 녹음 MP3(24kHz 모노, MPEG-2 Layer III)를 다시 인코딩하지 않고 프레임 단위로 풀어서 이어 붙인다.
// 차량·블루투스 오디오는 무음이 이어지면 출력을 껐다가 다음 소리에서 페이드인해 첫 음절이 잘린다.
// 그래서 쉬는 시간과 녹음 안의 조용한 프레임을 아주 작은 배경음 프레임으로 채운다.
(function (root) {
  const SIDE = 9, FDUR = 576 / 24000;
  const OUT_HDR = [0xff, 0xf3, 0x84, 0xc4], OUT_SIZE = 192, OUT_CAP = OUT_SIZE - 4 - SIDE; // 64kbps

  function bits(b, pos, n) { let v = 0; for (let i = 0; i < n; i++, pos++) v = v * 2 + ((b[pos >> 3] >> (7 - (pos & 7))) & 1); return v; }

  // 프레임별 { side, data, len23, gain, big, ws }
  function parse(b) {
    const out = [];
    let main = new Uint8Array(0);
    for (let i = 0; i + 144 <= b.length; i += 144) {
      if (b[i] !== 0xff || b[i + 1] !== 0xf3 || (b[i + 2] & 0xfe) !== 0x64 || (b[i + 3] >> 6) !== 3) throw new Error("지원하지 않는 MP3 형식");
      const side = b.slice(i + 4, i + 4 + SIDE), body = b.subarray(i + 4 + SIDE, i + 144);
      const back = side[0], len23 = bits(side, 9, 12), need = (len23 + 7) >> 3;
      const buf = new Uint8Array(main.length + body.length); buf.set(main); buf.set(body, main.length);
      const start = main.length - back;
      const ok = start >= 0 && start + need <= buf.length;
      out.push({ side, data: ok ? buf.slice(start, start + need) : new Uint8Array(0), ok, len23, big: bits(side, 21, 9), gain: bits(side, 30, 8), ws: bits(side, 47, 1) });
      main = buf.slice(Math.max(0, buf.length - 255));
    }
    return out;
  }
  // 조용한 프레임 찾기: 디코딩한 소리(pcm, 24kHz)에서 앞뒤까지 모두 -58dB 보다 작은 프레임만 (말소리는 건드리지 않음)
  function quietMask(n, pcm) {
    const q = new Uint8Array(n), loud = new Uint8Array(n + 3), lim = Math.pow(10, -58 / 10);
    for (let i = 0; i < n; i++) {
      let s = 0; const e = Math.min(pcm.length, (i + 1) * 576);
      for (let j = i * 576; j < e; j++) s += pcm[j] * pcm[j];
      loud[i] = s / 576 > lim ? 1 : 0;
    }
    for (let i = 0; i < n; i++) q[i] = (i && loud[i - 1]) || loud[i] || loud[i + 1] || loud[i + 2] ? 0 : 1;
    return q;
  }

  // 배경음 프레임: 낮은 주파수 쪽에 ±1 계수를 무작위로 둔 작은 잡음. gain 1 = 1.5dB
  function noiseFrames(gain) {
    const list = [];
    for (let k = 0; k < 64; k++) {
      let str = "";
      for (let l = 0; l < 160; l += 4) {
        let code = 0, sign = "";
        for (let j = 0; j < 4; j++) {
          const on = l + j > 2 && Math.random() < 1 / (1 + (l + j) / 40);
          code = code * 2 + (on ? 1 : 0);
          if (on) sign += Math.random() < 0.5 ? "0" : "1";
        }
        str += (15 - code).toString(2).padStart(4, "0") + sign; // count1 표 B
      }
      const len = str.length, data = new Uint8Array((len + 7) >> 3);
      for (let i = 0; i < len; i++) if (str[i] === "1") data[i >> 3] |= 128 >> (i & 7);
      // 사이드 정보: part2_3_length(9~20), big_values=0, global_gain(30~37), count1table_select=1(71)
      const side = new Uint8Array(SIDE);
      const put = (pos, n, v) => { for (let i = 0; i < n; i++) if ((v >> (n - 1 - i)) & 1) side[(pos + i) >> 3] |= 128 >> ((pos + i) & 7); };
      put(9, 12, len); put(30, 8, gain); put(71, 1, 1);
      list.push({ side, data });
    }
    return list;
  }

  // items: [{ bytes, quiet } 또는 { gap: 초 }] → { bytes, starts(항목별 시작 초), duration }
  function join(items, gain) {
    const count = it => it.bytes ? Math.floor(it.bytes.length / 144) : Math.max(0, Math.round(it.gap / FDUR));
    const total = items.reduce((a, it) => a + count(it), 0);
    const out = new Uint8Array(total * OUT_SIZE), starts = [];
    const noise = gain ? noiseFrames(gain) : [{ side: new Uint8Array(SIDE), data: new Uint8Array(0) }];
    let n = 0, p = 0; // n: 프레임 번호, p: 본문 데이터 쓰기 위치(헤더를 뺀 연속 위치)
    const emit = f => {
      p = Math.max(p, n * OUT_CAP - 255); // 앞 프레임의 남은 공간은 255바이트까지만 쓸 수 있음
      const o = n * OUT_SIZE;
      out.set(OUT_HDR, o); out.set(f.side, o + 4); out[o + 4] = n * OUT_CAP - p;
      let i = 0;
      while (i < f.data.length) {
        const fr = Math.floor(p / OUT_CAP), at = p % OUT_CAP, len = Math.min(OUT_CAP - at, f.data.length - i);
        out.set(f.data.subarray(i, i + len), fr * OUT_SIZE + 4 + SIDE + at);
        p += len; i += len;
      }
      n++;
      if (p > n * OUT_CAP) throw new Error("프레임 용량 초과");
    };
    const hush = () => emit(noise[Math.floor(Math.random() * noise.length)]);
    for (const it of items) {
      starts.push(n * FDUR);
      if (!it.bytes) { for (let k = count(it); k > 0; k--) hush(); continue; }
      const fr = parse(it.bytes);
      fr.forEach((f, i) => {
        const quiet = it.quiet ? it.quiet[i] : f.len23 === 0;
        if (quiet && gain) hush(); else emit(f);
      });
    }
    return { bytes: out, starts, duration: total * FDUR };
  }

  root.Mp3Join = { parse, quietMask, join, FDUR };
})(typeof window !== "undefined" ? window : globalThis);
