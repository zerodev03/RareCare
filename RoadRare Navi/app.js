  // =====================================================================
  // app.js — 이 파일 전체가 하는 일
  // 1) 증상 체크리스트를 화면에 그리고,
  // 2) 체크된 증상과 DISEASES(질환 데이터, diseases-data.js) 목록을 비교해서
  //    겹치는 정도가 높은 질환 Top 5를 계산하고,
  // 3) 1단계(증상 선택) → 2단계(결과 보기) → 3단계(의료진 리포트)로 넘어가는
  //    화면 전환과, 정보 카드(MPS 비교표 등) 펼치기/접기, 삼성서울병원
  //    상세 정보 사이드바까지 전부 담당합니다.
  // React 같은 프레임워크 없이 순수 JS(바닐라 JS)로 DOM을 직접 만들고
  // 지우는 방식이라, 위에서 아래로 순서대로 읽으면 흐름을 따라갈 수 있어요.
  // =====================================================================

  // 자주 쓰는 DOM 요소들을 미리 변수로 꺼내둡니다.
  const form = document.getElementById("symptomForm");       // 증상 체크박스들이 들어있는 폼
  const resultList = document.getElementById("resultList");   // 분석 결과 카드가 쌓이는 영역
  const selectedCountEl = document.getElementById("selectedCount"); // "N개 선택됨" 표시
  const toStep2Btn = document.getElementById("toStep2Btn");   // "결과 보기" 버튼(2단계로 이동)

  // 초진(초기 환자)/정기검진 모드 관련 DOM 요소들
  const modeFirstVisitBtn = document.getElementById("modeFirstVisitBtn");
  const modeFollowupBtn = document.getElementById("modeFollowupBtn");
  const firstVisitReassurance = document.getElementById("firstVisitReassurance");
  const reportCard = document.getElementById("reportCard");
  const firstVisitReportCard = document.getElementById("firstVisitReportCard");

  // ---------- 초진/정기검진 모드 ----------
  // 아직 진단 전이라 "진단 방랑" 중인 가족(초진)과, 이미 진단받고 ERT 등
  // 정기 치료를 받는 환자/보호자(정기 검진)는 필요한 화면이 다릅니다.
  // isFirstVisitMode가 true면 (1) 증상 체크리스트가 일상어 중심의 축소판
  // ("초기 신호 체크리스트")으로 바뀌고, (2) 결과 점수 계산에 MPS 조기
  // 신호 가중치가 더해지며, (3) 결과·리포트 화면에 안심 문구와 초진 전용
  // 리포트가 노출됩니다. 기본값은 false(정기 검진 모드)로, 기존 화면과
  // 완전히 동일하게 시작합니다.
  let isFirstVisitMode = false;

  // 초진 모드에서 MPS 계열 질환에 더해주는 가산점. EARLY_SIGN_CHECKLIST가
  // 가리키는 "초기 신호" 증상이 하나라도 겹쳤을 때만 적용됩니다.
  const EARLY_MODE_MPS_BONUS = 15;

  // ---------- 체크리스트 그리기 ----------
  // SYMPTOM_GROUPS(diseases-data.js)는 "근골격", "신경·감각" 같은 신체 부위별로
  // 증상 이름을 묶어놓은 객체입니다. 그룹마다 <fieldset>을 하나씩 만들고,
  // 그 안에 체크박스(.chip)를 증상 개수만큼 만들어 넣습니다.
  Object.entries(SYMPTOM_GROUPS).forEach(([groupName, symptoms]) => {
    const fieldset = document.createElement("fieldset");
    fieldset.className = "general-symptom-fieldset"; // 초진 모드에서 통째로 숨길 때 쓰는 표식
    const legend = document.createElement("legend");
    legend.textContent = groupName; // 예: "근골격 (뼈·관절·근육)"
    fieldset.appendChild(legend);

    const grid = document.createElement("div");
    grid.className = "chip-grid"; // 체크박스들을 격자로 배치하는 컨테이너

    symptoms.forEach((symptom) => {
      // 체크박스 하나 + 글자 하나를 묶어서 알약 모양(.chip) 라벨로 만듭니다.
      const label = document.createElement("label");
      label.className = "chip";

      const input = document.createElement("input");
      input.type = "checkbox";
      input.name = "symptom";
      input.value = symptom; // 체크되면 이 증상 이름이 선택값으로 쓰임
      input.id = "symptom-" + symptom;
      // 체크/해제할 때마다 "N개 선택됨" 숫자와 버튼 활성화 상태를 갱신
      input.addEventListener("change", updateSelectedCount);

      const span = document.createElement("span");
      span.textContent = symptom;

      label.appendChild(input);
      label.appendChild(span);
      grid.appendChild(label);
    });

    fieldset.appendChild(grid);
    form.appendChild(fieldset);
  });

  // ---------- 초진 전용 "초기 신호" 체크리스트 그리기 ----------
  // EARLY_SIGN_CHECKLIST(diseases-data.js)는 딱딱한 의학 용어 대신 보호자가
  // 바로 이해할 수 있는 일상어 문장으로 적힌 조기 신호 목록입니다. 체크박스
  // 하나는 실제로는 matches 배열에 적힌 "정식 증상 이름"(위 일반 체크리스트가
  // 쓰는 이름) 하나 이상과 연결되어 있고, 실제 매칭 계산은 그 정식 이름으로
  // 그대로 수행됩니다. 평소엔 숨겨뒀다가(hidden) 초진 모드일 때만 보여줍니다.
  //
  // 11개 항목은 [성장·골격·관절] / [호흡·이비인후과·치아] / [외형·복부·눈]
  // 3개 소그룹(item.group)으로 나뉘어 있습니다. 배열은 이미 그룹별로
  // 순서대로 묶여 있으므로, group 값이 바뀔 때마다 작은 소제목(.early-group-
  // heading)과 그 그룹 전용 chip-grid를 하나씩 새로 만들어 추가합니다.
  // 체크박스의 value는 그룹과 무관하게 "EARLY_SIGN_CHECKLIST 전체 배열
  // 안에서의 인덱스"를 그대로 쓰기 때문에, 그룹으로 나눠 그려도 매칭/리포트
  // 로직(전부 인덱스 기반)은 전혀 바뀌지 않습니다.
  const earlyFieldset = document.createElement("fieldset");
  earlyFieldset.className = "early-symptom-fieldset";
  earlyFieldset.hidden = true;

  const earlyLegend = document.createElement("legend");
  earlyLegend.textContent = "초기 신호 체크리스트 (일상어)";
  earlyFieldset.appendChild(earlyLegend);

  let currentEarlyGroup = null;
  let currentEarlyGrid = null;

  EARLY_SIGN_CHECKLIST.forEach((item, idx) => {
    if (item.group !== currentEarlyGroup) {
      currentEarlyGroup = item.group;

      const groupHeading = document.createElement("div");
      groupHeading.className = "early-group-heading";
      groupHeading.textContent = item.group;
      earlyFieldset.appendChild(groupHeading);

      currentEarlyGrid = document.createElement("div");
      currentEarlyGrid.className = "chip-grid";
      earlyFieldset.appendChild(currentEarlyGrid);
    }

    const label = document.createElement("label");
    label.className = "chip";

    const input = document.createElement("input");
    input.type = "checkbox";
    input.name = "earlySignal";
    input.value = String(idx); // EARLY_SIGN_CHECKLIST에서의 인덱스를 값으로 사용
    input.id = "earlySignal-" + idx;
    input.addEventListener("change", updateSelectedCount);

    const span = document.createElement("span");
    span.textContent = item.label;

    label.appendChild(input);
    label.appendChild(span);
    currentEarlyGrid.appendChild(label);
  });

  form.appendChild(earlyFieldset);

  // 지금 모드(초진/정기검진)에서 실제로 화면에 보이는 체크박스들의 선택자.
  function activeSymptomSelector() {
    return isFirstVisitMode ? 'input[name="earlySignal"]:checked' : 'input[name="symptom"]:checked';
  }

  // 현재 체크되어 있는 "정식 증상 이름"들만 배열로 뽑아줍니다.
  // 정기검진 모드: 체크된 symptom 체크박스 값을 그대로 씀(기존 동작과 동일).
  // 초진 모드: 체크된 earlySignal 체크박스가 가리키는 EARLY_SIGN_CHECKLIST
  //           항목의 matches 배열(정식 증상 이름들)을 모아 중복 없이 합칩니다.
  function getSelectedSymptoms() {
    if (isFirstVisitMode) {
      const names = new Set();
      Array.from(form.querySelectorAll('input[name="earlySignal"]:checked')).forEach((el) => {
        EARLY_SIGN_CHECKLIST[Number(el.value)].matches.forEach((name) => names.add(name));
      });
      return Array.from(names);
    }
    return Array.from(form.querySelectorAll('input[name="symptom"]:checked')).map((el) => el.value);
  }

  // 선택된 "체크박스 개수"(모드와 무관하게 사용자가 실제로 누른 개수)를 화면에
  // 표시하고, 하나도 선택 안 됐으면 "결과 보기" 버튼을 눌러도 다음 단계로
  // 못 넘어가게 막습니다.
  function updateSelectedCount() {
    const n = form.querySelectorAll(activeSymptomSelector()).length;
    selectedCountEl.textContent = n + "개 선택됨";
    toStep2Btn.disabled = n === 0;
  }

  // ---------- 매칭 로직 ----------
  // 사용자가 고른 증상과 각 질환의 증상 목록을 비교해서, 비슷한 정도를
  // 점수로 매긴 뒤 상위 5개만 골라 돌려주는 핵심 함수입니다.
  // 이건 의학적 진단이 아니라 "증상이 얼마나 겹치는지"를 계산하는
  // 단순 비교 로직이라는 점이 중요합니다(화면에도 안내 문구로 명시됨).
  function matchDiseases(selectedSymptoms) {
    const selectedSet = new Set(selectedSymptoms);
    const results = [];

    DISEASES.forEach((disease) => {
      const diseaseSet = new Set(disease.symptoms);
      // 사용자가 고른 증상 중, 이 질환의 증상 목록에도 들어있는 것만 추림
      const matched = [...selectedSet].filter((s) => diseaseSet.has(s));

      // 하나도 안 겹치면 이 질환은 결과에서 제외
      if (matched.length === 0) return;

      // coverage: "이 질환이 가진 증상 중 몇 %를 사용자가 체크했는가"
      const coverage = Math.round((matched.length / diseaseSet.size) * 100);
      // precision: "사용자가 체크한 증상 중 몇 %가 이 질환과 겹치는가"
      const precision = selectedSet.size ? Math.round((matched.length / selectedSet.size) * 100) : 0;
      // 두 지표의 평균을 최종 "참고 유사도" 점수로 사용
      let score = Math.round((coverage + precision) / 2);

      // ---------- 초진 모드 전용 가중치 ----------
      // 이 데모 전체가 "뮤코다당증(MPS) 조기 발견"에 초점이 맞춰진 앱이기
      // 때문에, 초진(진단 방랑) 모드에서는 겹친 증상 중 하나라도
      // EARLY_SIGNAL_SYMPTOMS(= 초기 신호 체크리스트가 가리키는 정식
      // 증상들)에 해당하고 그 질환이 뮤코다당증(MPS) 계열이면 점수에
      // 가산점을 더해줍니다. 아직 진단받지 못한 가족이 MPS 가능성을
      // 더 빨리 눈치챌 수 있게 하기 위함이며, 다른 질환이나 정기검진
      // 모드의 계산 방식에는 전혀 영향을 주지 않습니다.
      if (isFirstVisitMode && disease.category === "뮤코다당증(MPS)") {
        const hasEarlySignal = matched.some((s) => EARLY_SIGNAL_SYMPTOMS.has(s));
        if (hasEarlySignal) {
          score = Math.min(100, score + EARLY_MODE_MPS_BONUS);
        }
      }

      results.push({
        ...disease,                       // 질환의 원래 정보(이름, 과, 설명 등)를 그대로 복사
        matched_symptoms: matched.sort(), // 겹친 증상 목록(가나다순 정렬)
        total_symptoms: diseaseSet.size,
        coverage,
        precision,
        score,
      });
    });

    // 점수 높은 순으로 정렬한 뒤 상위 5개만 반환
    results.sort((a, b) => b.score - a.score);
    return results.slice(0, 5);
  }

  // ---------- 결과 그리기 ----------
  // matchDiseases()가 계산한 결과 배열을 받아서, 질환 카드(.disease-card)로
  // 하나씩 그려 resultList 안에 채워 넣습니다.
  function renderResults(results) {
    resultList.innerHTML = ""; // 이전 결과를 비우고 새로 그림

    if (results.length === 0) {
      // 겹치는 질환이 하나도 없을 때 보여주는 안내 문구
      resultList.innerHTML = '<p class="empty-state">선택한 증상과 겹치는 질환 정보가 없습니다. 1단계로 돌아가 증상을 다시 선택해보세요.</p>';
      return;
    }

    results.forEach((d, idx) => {
      const card = document.createElement("article");
      card.className = "disease-card";
      // 템플릿 리터럴(백틱 문자열)로 카드 내부 HTML을 한 번에 조립합니다.
      card.innerHTML = `
        <div class="disease-top">
          <div class="disease-name"><span class="disease-rank">${idx + 1}</span>${d.name_kr}<span class="en">${d.name_en}</span></div>
          <div class="score-tag">참고 유사도 ${d.score}%</div>
        </div>
        <div class="meter-track"><div class="meter-fill" style="width:${d.score}%"></div></div>
        <div class="tag-row">
          <span class="disease-category">${d.category}</span>
          ${d.lsd ? '<span class="lsd-tag">리소좀 축적 질환</span>' : ""}
          ${d.skeletal ? '<span class="skeletal-tag">골이형성증</span>' : ""}
        </div>
        <span class="dept-tag">관련 진료과 · ${d.dept}</span>
        <p class="disease-note">${d.note}</p>
        <p class="matched-line">겹치는 증상 <b>${d.matched_symptoms.length}/${d.total_symptoms}</b> · ${d.matched_symptoms.join(", ")}</p>
      `;
      resultList.appendChild(card);
    });
  }

  // ---------- SMC 다학제(MDT) 다양성 가이드 ----------
  // 참고 결과(results) 중 MDT_DEPT_GUIDE(diseases-data.js)에 데이터가 있는
  // 질환(=MPS 아형) 중 점수가 가장 높은 것 하나를 찾아서 2단계 결과 화면에
  // 추천 분과 조합 카드를 그립니다. results는 이미 점수 높은 순으로 정렬돼
  // 있으므로 find()로 찾은 첫 항목이 곧 "매칭률이 가장 높은 MPS 아형"입니다.
  // 결과에 MPS 아형이 하나도 없으면 카드 전체를 숨깁니다.
  function renderMdtGuide(results) {
    const mdtGuide = document.getElementById("mdtGuide");
    const match = results.find((d) => MDT_DEPT_GUIDE[d.id]);

    if (!match) {
      mdtGuide.hidden = true;
      return;
    }

    const guide = MDT_DEPT_GUIDE[match.id];
    mdtGuide.hidden = false;
    document.getElementById("mdtGuideDiseaseName").textContent = match.name_kr;
    document.getElementById("mdtGuideSummary").textContent = guide.summary;
    document.getElementById("mdtDeptRow").innerHTML = guide.depts.map((d) => `
      <span class="mdt-dept-chip"><b>${d.name}</b><span class="mdt-dept-role">${d.role}</span></span>
    `).join("");
  }

  // ---------- 초진 전용 "다학제(MDT) 내비게이션 타임라인" ----------
  // renderMdtGuide와 달리 이 타임라인은 아형마다 내용이 달라지지 않는
  // "고정된 4단계" 안내라서(body.html에 이미 다 적혀 있음), app.js가
  // 할 일은 보여줄지 말지만 정하는 겁니다: 초진 모드이면서, 참고 결과
  // 중에 MDT_DEPT_GUIDE가 있는(=MPS 아형) 질환이 하나라도 있을 때만
  // 보여줍니다. 정기검진 모드에서는 항상 숨겨져 있습니다.
  function renderMdtTimeline(results) {
    const timeline = document.getElementById("mdtTimeline");
    timeline.hidden = !(isFirstVisitMode && results.some((d) => MDT_DEPT_GUIDE[d.id]));
  }

  // 마지막으로 계산한 분석 결과를 저장해뒀다가, 3단계 리포트를 만들 때 재사용합니다.
  let lastResults = [];

  // 선택된 증상으로 매칭을 돌리고, 그 결과를 화면에 그리는 한 쌍의 동작을 묶은 함수
  function runAnalysis() {
    lastResults = matchDiseases(getSelectedSymptoms());
    renderResults(lastResults);
    renderMdtGuide(lastResults);
    renderMdtTimeline(lastResults);
  }

  // 체크박스를 전부 해제하고 결과 영역도 초기 안내 문구로 되돌립니다.
  function resetAll() {
    form.querySelectorAll('input[name="symptom"], input[name="earlySignal"]').forEach((el) => { el.checked = false; });
    updateSelectedCount();
    resultList.innerHTML = '<p class="empty-state">증상을 선택하고 "결과 보기"를 눌러보세요.</p>';
    lastResults = [];
    document.getElementById("mdtGuide").hidden = true; // 다학제 가이드 카드도 함께 초기화
    document.getElementById("mdtTimeline").hidden = true; // 다학제 내비게이션 타임라인도 함께 초기화
  }

  document.getElementById("resetBtn").addEventListener("click", resetAll);

  // ---------- 초진/정기검진 모드 전환 ----------
  // 토글 버튼을 누르면: (1) 버튼 자체의 활성 표시를 바꾸고, (2) 일반
  // 증상 그룹 fieldset들과 초진 전용 fieldset을 서로 숨김/표시로 맞바꾸고,
  // (3) 모드가 바뀌면 이전에 체크해둔 것과 분석 결과가 뒤섞이지 않도록
  // 전부 초기화합니다.
  function setPatientMode(firstVisit) {
    isFirstVisitMode = firstVisit;

    modeFirstVisitBtn.classList.toggle("active", firstVisit);
    modeFirstVisitBtn.setAttribute("aria-pressed", String(firstVisit));
    modeFollowupBtn.classList.toggle("active", !firstVisit);
    modeFollowupBtn.setAttribute("aria-pressed", String(!firstVisit));

    form.querySelectorAll(".general-symptom-fieldset").forEach((el) => { el.hidden = firstVisit; });
    earlyFieldset.hidden = !firstVisit;

    resetAll();
  }

  modeFirstVisitBtn.addEventListener("click", () => setPatientMode(true));
  modeFollowupBtn.addEventListener("click", () => setPatientMode(false));

  // ---------- 3단계 위자드 ----------
  // 화면은 1(증상 선택)·2(결과)·3(리포트) 세 단계로 나뉘어 있고,
  // data-step 속성 값으로 어느 단계인지 구분합니다. goToStep()은
  // 요청받은 단계만 보이게(hidden=false) 하고 나머지는 숨기는 역할입니다.
  const wizardSteps = Array.from(document.querySelectorAll(".wizard-step"));
  const stepDots = Array.from(document.querySelectorAll(".step-dot")); // 상단의 진행 표시 점

  function goToStep(step) {
    wizardSteps.forEach((el) => { el.hidden = Number(el.dataset.step) !== step; });
    stepDots.forEach((dot) => {
      const dotStep = Number(dot.dataset.step);
      dot.classList.toggle("active", dotStep === step);   // 현재 단계 점은 강조
      dot.classList.toggle("done", dotStep < step);        // 지나온 단계 점은 완료 표시
    });
    // 단계가 바뀌면 위자드 영역 맨 위로 자동 스크롤
    document.getElementById("wizard").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // 각 버튼 클릭에 맞는 단계 전환 동작을 연결합니다.
  document.getElementById("toStep2Btn").addEventListener("click", () => {
    runAnalysis(); // 2단계로 가기 전에 분석을 한 번 실행
    firstVisitReassurance.hidden = !isFirstVisitMode; // 초진 모드일 때만 안심 문구 노출
    goToStep(2);
  });
  document.getElementById("toStep1Btn").addEventListener("click", () => goToStep(1));
  document.getElementById("toStep3Btn").addEventListener("click", () => {
    buildReport(); // 3단계로 가기 전에 리포트 내용을 채움
    goToStep(3);
  });
  document.getElementById("toStep2FromReportBtn").addEventListener("click", () => goToStep(2));
  document.getElementById("restartBtn").addEventListener("click", () => {
    resetAll();
    goToStep(1);
  });

  // ---------- 의료진 리포트 ----------
  // 3단계에서 보여주는, 진료실에서 보여주기 좋은 요약 리포트를 조립합니다.
  const printReportBtn = document.getElementById("printReportBtn");

  // 2단계의 renderMdtGuide()와 같은 MDT_DEPT_GUIDE 데이터를 재사용해서,
  // 리포트 상단에 "다학제 접근이 필요한 케이스" 요약 문구와 분과별
  // 체크리스트(☐ 표시)를 넣어줍니다. 여러 과 선생님이 한 장을 돌려
  // 보며 자기 분과만 바로 찾아볼 수 있게 하기 위함입니다. MPS 아형이
  // 결과에 없으면 배너 전체를 숨깁니다.
  function renderMdtReportBlock() {
    const banner = document.getElementById("mdtReportBanner");
    const match = lastResults.find((d) => MDT_DEPT_GUIDE[d.id]);

    if (!match) {
      banner.hidden = true;
      return;
    }

    const guide = MDT_DEPT_GUIDE[match.id];
    banner.hidden = false;

    const deptNames = guide.depts.map((d) => d.name).join("/");
    document.getElementById("mdtReportSummary").textContent =
      `본 환자는 아형별 특성상 [${deptNames}] 등 다학제적(MDT) 접근이 다양하게 연계되는 케이스입니다.`;

    document.getElementById("mdtReportDeptChecklist").innerHTML = guide.depts.map((d) => `
      <span class="mdt-check-item"><span class="mdt-check-box" aria-hidden="true"></span>${d.name} · ${d.role}</span>
    `).join("");
  }

  function buildReport() {
    // 초진 모드면 기존 리포트 대신 초진 전용 "예비 스캔 리포트"를 채우고,
    // 두 리포트 카드 중 해당하는 쪽만 보이게 전환합니다.
    if (isFirstVisitMode) {
      reportCard.hidden = true;
      firstVisitReportCard.hidden = false;
      buildFirstVisitReport();
      return;
    }
    reportCard.hidden = false;
    firstVisitReportCard.hidden = true;
    renderMdtReportBlock();

    const symptoms = getSelectedSymptoms();

    // 오늘 날짜를 "2026년 10월 6일" 같은 한국어 형식으로 표시
    document.getElementById("reportDate").textContent = new Date().toLocaleDateString("ko-KR", {
      year: "numeric", month: "long", day: "numeric",
    });
    document.getElementById("reportSymptomCount").textContent = symptoms.length;
    document.getElementById("reportSymptoms").textContent = symptoms.length
      ? symptoms.join(", ")
      : "선택된 증상이 없습니다.";

    const list = document.getElementById("reportList");
    list.innerHTML = "";

    if (lastResults.length === 0) {
      list.innerHTML = "<li>참고할 후보 질환이 없습니다. 증상을 선택하고 먼저 분석해보세요.</li>";
    } else {
      // 2단계에서 계산해둔 lastResults(상위 5개)를 그대로 리포트 목록으로 재사용
      lastResults.forEach((d, idx) => {
        const li = document.createElement("li");
        // 리소좀 축적 질환/골이형성증이면 각각 다른 색의 태그를 붙여줌
        const tag = d.lsd
          ? `<span class="report-item-tag" style="color:var(--accent-strong)">리소좀 축적 질환</span>`
          : d.skeletal
          ? `<span class="report-item-tag" style="color:var(--bone)">골이형성증</span>`
          : "";
        li.innerHTML = `
          <div class="report-item-top">
            <span class="report-rank-badge">${idx + 1}순위 의심</span>
            <span class="report-item-score">참고 유사도 ${d.score}%</span>
          </div>
          <div class="report-item-name"><b>${d.name_kr}</b><span class="report-en">${d.name_en}</span>${tag}</div>
          <div class="report-item-meta">관련 진료과 · ${d.dept}</div>
          <div class="report-item-symptoms">겹치는 증상: ${d.matched_symptoms.join(", ")} (${d.matched_symptoms.length}/${d.total_symptoms})</div>
        `;
        list.appendChild(li);
      });
    }
  }

  // ---------- 초진 전용 "예비 스캔 리포트" ----------
  // 아직 진단받지 못한 가족이 소아과·정형외과·이비인후과·안과 등 처음
  // 만나는 의료진에게 10초 안에 보여줄 수 있도록, 기존 의료진 리포트보다
  // 훨씬 간결한 한 장짜리 레이아웃으로 채워 넣습니다. firstVisitReportCard는
  // reportCard와 똑같이 .report-card 클래스를 쓰고 있어서, 인쇄할 때
  // 다른 요소를 숨기는 기존 CSS 규칙(@media print)이 그대로 적용됩니다.
  function buildFirstVisitReport() {
    const checkedLabels = Array.from(form.querySelectorAll('input[name="earlySignal"]:checked'))
      .map((el) => EARLY_SIGN_CHECKLIST[Number(el.value)].label);

    document.getElementById("firstVisitReportDate").textContent = new Date().toLocaleDateString("ko-KR", {
      year: "numeric", month: "long", day: "numeric",
    });
    document.getElementById("firstVisitReportSignals").textContent = checkedLabels.length
      ? checkedLabels.join(" / ")
      : "체크된 초기 신호가 없습니다.";

    // 2단계 mdtTimeline과 동일한 조건(MPS 아형이 결과에 있을 때)으로
    // 리포트용 "다학제 검사 순서 가이드" 블록을 보여줄지 정합니다.
    document.getElementById("mdtReportTimelineBlock").hidden =
      !lastResults.some((d) => MDT_DEPT_GUIDE[d.id]);

    const list = document.getElementById("firstVisitReportList");
    list.innerHTML = "";

    if (lastResults.length === 0) {
      list.innerHTML = "<li>참고할 후보 질환이 없습니다. 초기 신호를 체크하고 먼저 분석해보세요.</li>";
      return;
    }

    // MPS 계열을 맨 위로 올려서, 의료진이 가장 먼저 확인해야 할 후보가
    // 한눈에 보이게 합니다(점수 재계산이 아니라 "표시 순서"만 조정).
    const sorted = [...lastResults].sort((a, b) => {
      const aMps = a.category === "뮤코다당증(MPS)" ? 1 : 0;
      const bMps = b.category === "뮤코다당증(MPS)" ? 1 : 0;
      if (aMps !== bMps) return bMps - aMps;
      return b.score - a.score;
    });

    sorted.forEach((d, idx) => {
      const li = document.createElement("li");
      const mpsFlag = d.category === "뮤코다당증(MPS)"
        ? '<span class="report-item-tag first-visit-mps-flag">MPS 조기 선별 주의</span>'
        : "";
      li.innerHTML = `
        <div class="report-item-top">
          <span class="report-rank-badge">${idx + 1}순위 의심</span>
          <span class="report-item-score">참고 유사도 ${d.score}%</span>
        </div>
        <div class="report-item-name"><b>${d.name_kr}</b><span class="report-en">${d.name_en}</span>${mpsFlag}</div>
        <div class="report-item-meta">관련 진료과 · ${d.dept}</div>
        <div class="report-item-symptoms">겹치는 증상: ${d.matched_symptoms.join(", ")} (${d.matched_symptoms.length}/${d.total_symptoms})</div>
      `;
      list.appendChild(li);
    });
  }

  // "인쇄하기" 버튼은 브라우저의 기본 인쇄 기능(window.print)을 그대로 호출
  printReportBtn.addEventListener("click", () => window.print());
  document.getElementById("printFirstVisitReportBtn").addEventListener("click", () => window.print());

  // ---------- 정보 토글 (MPS / 거점병원 / LSD / 골이형성증 / 첫 진료 가이드, 한 번에 하나만) ----------
  // 헤더에 있는 5개의 "~ 보기" 버튼과, 각 버튼이 펼치는 정보 섹션을 짝지어둔 목록입니다.
  const infoToggles = [
    { btn: document.getElementById("mpsToggleBtn"), section: document.getElementById("mpsCompare"), label: "MPS 아형별 비교" },
    { btn: document.getElementById("hospitalToggleBtn"), section: document.getElementById("hospitalSection"), label: "희귀질환 거점병원" },
    { btn: document.getElementById("lsdToggleBtn"), section: document.getElementById("lsdSection"), label: "리소좀 축적 질환" },
    { btn: document.getElementById("skeletalToggleBtn"), section: document.getElementById("skeletalSection"), label: "골이형성증" },
    { btn: document.getElementById("firstVisitGuideToggleBtn"), section: document.getElementById("firstVisitGuideSection"), label: "첫 진료 실전 가이드" },
  ];

  // target 섹션을 펼치고 나머지는 전부 접는 "아코디언" 동작.
  // 같은 버튼을 다시 누르면(이미 펼쳐진 상태라면) 접기만 하고 끝냅니다.
  function openInfoToggle(target) {
    const willShow = target.section.hidden; // 지금 숨겨져 있던 섹션이면 펼치려는 것

    infoToggles.forEach((item) => {
      const shouldShow = willShow && item === target; // 펼칠 대상은 target 하나뿐
      item.section.hidden = !shouldShow;
      item.btn.setAttribute("aria-expanded", String(shouldShow));
      item.btn.textContent = `${item.label} ${shouldShow ? "접기" : "보기"}`; // 버튼 글자도 "보기"/"접기"로 전환
    });

    // 정보 카드를 펼치는 동안은 증상 선택 등 위자드 영역을 숨겨서 보기 편하게 합니다.
    document.getElementById("wizard").hidden = willShow;

    if (willShow) {
      target.section.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  infoToggles.forEach((item) => {
    item.btn.addEventListener("click", () => openInfoToggle(item));
  });

  // ---------- 삼성서울병원 상세 정보 사이드바 (터치 시 우측 슬라이드) ----------
  // 거점병원 목록에서 "삼성서울병원"을 누르면, 화면 오른쪽에서 추천 분과·예약
  // 링크 등을 보여주는 사이드 드로어(drawer)가 슬라이드로 열립니다.
  const samsungHospitalBtn = document.getElementById("samsungHospital");
  const samsungDrawer = document.getElementById("samsungDrawer");
  const samsungDrawerBackdrop = document.getElementById("samsungDrawerBackdrop"); // 뒤쪽을 어둡게 덮는 배경
  const samsungDrawerClose = document.getElementById("samsungDrawerClose");

  function openSamsungDrawer() {
    samsungDrawer.classList.add("open");
    samsungDrawer.setAttribute("aria-hidden", "false");
    samsungDrawerBackdrop.hidden = false;
    // hidden을 막 풀어준 다음 프레임에 open 클래스를 붙여야 CSS 트랜지션(페이드인)이 자연스럽게 재생됨
    requestAnimationFrame(() => samsungDrawerBackdrop.classList.add("open"));
    samsungHospitalBtn.setAttribute("aria-expanded", "true");
    samsungHospitalBtn.classList.add("drawer-open");
  }

  function closeSamsungDrawer() {
    samsungDrawer.classList.remove("open");
    samsungDrawer.setAttribute("aria-hidden", "true");
    samsungDrawerBackdrop.classList.remove("open");
    samsungHospitalBtn.setAttribute("aria-expanded", "false");
    samsungHospitalBtn.classList.remove("drawer-open");
    // 배경 페이드아웃 트랜지션이 끝난 뒤에야 완전히 hidden 처리(끊기지 않고 자연스럽게 사라지도록)
    samsungDrawerBackdrop.addEventListener("transitionend", () => {
      if (!samsungDrawerBackdrop.classList.contains("open")) samsungDrawerBackdrop.hidden = true;
    }, { once: true });
  }

  // 버튼을 누를 때마다 열림/닫힘 상태를 토글
  samsungHospitalBtn.addEventListener("click", () => {
    const isOpen = samsungDrawer.classList.contains("open");
    if (isOpen) {
      closeSamsungDrawer();
    } else {
      openSamsungDrawer();
    }
  });

  // 닫기 버튼, 배경 클릭, Esc 키 세 가지 방법으로 모두 드로어를 닫을 수 있게 함
  samsungDrawerClose.addEventListener("click", closeSamsungDrawer);
  samsungDrawerBackdrop.addEventListener("click", closeSamsungDrawer);

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && samsungDrawer.classList.contains("open")) closeSamsungDrawer();
  });

  // ---------- 초기 실행 ----------
  // 페이지를 처음 열면 선택된 증상이 없는 상태로 시작하므로,
  // "0개 선택됨" 표시와 함께 빈 분석 결과를 한 번 그려둡니다.
  updateSelectedCount();
  runAnalysis();
