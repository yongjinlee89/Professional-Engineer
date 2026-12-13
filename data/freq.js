// 기본 용어(terms-a~d)의 기출 빈도 (3=자주, 2=가끔, 1=드묾). 파일에 freq 가 없는 용어에만 적용.
(function () {
  const F3 = "a-machine-scope a-bulldozer a-excavator a-loader a-dump-truck a-tractive-force a-travel-resistance a-soil-conversion a-hourly-output a-cycle-matching a-machine-selection a-mechanized-plan b-mobile-crane b-tower-crane b-crane-stability b-wire-rope-discard b-overload-limiter b-concrete-pump b-vibratory-roller c-hydraulic-pump-types c-cavitation c-surge-pressure c-relief-valve c-counterbalance-valve c-accumulator c-load-sensing c-viscosity-index c-contamination-nas c-oil-temp-rise c-torque-converter c-hst c-undercarriage c-track-tension d-diesel-knock-cetane d-common-rail d-turbo-intercooler d-dpf d-scr d-nonroad-emission d-fatigue-sn d-heat-treatment d-weld-defects d-ndt d-rolling-bearing-life d-gear-strength";
  const F1 = "b-tamping-roller b-tire-roller b-truck-mixer b-rcd b-drilling-machine b-earth-auger b-hydraulic-hammer b-outrigger c-chattering c-unload-valve c-reducing-valve c-sequence-valve c-cylinder-cushion c-directional-valve c-powershift c-final-drive d-doc d-operator-license d-work-plan";
  const f = {};
  F3.split(" ").forEach(id => f[id] = 3);
  F1.split(" ").forEach(id => f[id] = 1);
  // 기존 묶음 분야를 기출 출제기준 분야로 재배치
  const CAT = {
    "d-fatigue-sn": "재료역학", "d-stress-concentration": "재료역학", "d-creep": "금속재료",
    "d-heat-treatment": "금속재료", "d-surface-hardening": "금속재료",
    "d-weld-defects": "용접공학", "d-ndt": "용접공학",
    "d-wear-lubrication": "기계요소설계", "d-rolling-bearing-life": "기계요소설계", "d-gear-strength": "기계요소설계"
  };
  (window.TERMS || []).forEach(t => { if (!t.freq) t.freq = f[t.id] || 2; if (CAT[t.id]) t.cat = CAT[t.id]; });
})();
