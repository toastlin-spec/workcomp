/* 補助規則檔 ─ 辦法修訂時只需改這個檔案
   依據：勞工職業災害保險及保護法（111.05.01 施行）、勞工保險條例（普通事故）、
         勞動基準法第 59 條、勞工請假規則第 4、5 條、
         山隆通運 H2G002 同仁福利優惠實施辦法（A2 版，2021.04.01）、
         新光產險團體傷害保險（承辦提供之定稿摘要）
   案件類型 kind：occ 職業災害／acc 非職災・意外傷害／ill 非職災・疾病
   申請對象 who ：self 同仁本人／family 同仁家屬（rel：spouse 配偶、parent 父母、child12 子女滿12歲、child 子女未滿12歲、grand 祖父母）
   每個項目：k 適用類型、who 對象；applies(c,x) 是否列入；elig(c,x) 不符資格原因；
            amount(c,x) 估算金額；due(c,x) 截止日 {d,t}；when/calc/term 為「規則一覽」說明文字 */
window.RULES = (() => {
  const CFG = {
    insMax: 72800,          // 災保月投保薪資上限
    laborMax: 45800,        // 勞保（普通事故）月投保薪資上限
    grpMedCap: 10000,       // 團保 實支實付 每次事故上限
    grpMedWindow: 180,      // 團保 受傷後幾日內就醫
    grpDaily: 1000,         // 團保 住院日額
    grpDailyMax: 90,        // 團保 住院日額 每次傷害給付日數上限（以保單為準）
    grpDeath: null,         // 團保 身故保險金（待補，可在「設定」填）
    grpDisab: null          // 團保 失能保險金 最高額（待補，可在「設定」填）
  };
  const S = {
    gov: { name: '勞保局', short: '勞保局' },
    emp: { name: '雇主（勞基法／請假規則）', short: '雇主' },
    wel: { name: '福委會（H2G002）', short: '福委會' },
    grp: { name: '團保（新光產險）', short: '團保' }
  };
  const KIND = { occ: '職業災害', acc: '非職災・意外傷害', ill: '非職災・疾病' };
  const REL = { spouse: '配偶', parent: '父母', child12: '子女（滿 12 歲）', child: '子女（未滿 12 歲）', grand: '祖父母' };
  const ALL = ['occ', 'acc', 'ill'], NON = ['acc', 'ill'], OCC = ['occ'], ACC = ['occ', 'acc'];

  const pumpYear = (c, x) => c.role === 'pump' && x.tenureM < 12 ? '加油員須任職滿一年' : '';
  const lab = c => Math.min(+c.ins || 0, CFG.laborMax);
  const insY = c => +c.insY || 0;
  // 勞保普通傷病補助費：住院不能工作第 4 日起，平均月投保薪資半數；6 個月，年資滿 1 年者再加 6 個月
  const nsickDays = (c, x) => Math.min(Math.max(x.hospDays - 3, 0), insY(c) >= 1 ? 365 : 180);
  const nsick = (c, x) => nsickDays(c, x) * lab(c) / 30 * 0.5;
  // 雇主：普通傷病假 1 年內 30 日內工資折半，勞保普通傷病給付未達工資半數者由雇主補足
  const empSick = (c, x) => { let t = 0; const n = Math.min(x.days, 30);
    for (let d = 1; d <= n; d++) t += Math.max(0, x.wage / 60 - (d > 3 && d <= x.hospDays ? lab(c) / 60 : 0)); return t; };
  const famMedRel = c => c.rel === 'grand' ? '醫療補助對象限配偶、父母、子女，不含祖父母' : '';
  const copayElig = (c, x) => +c.copay > 0 ? (+c.copay < 500 ? '核定金額低於 500 元不得申請' : pumpYear(c, x))
    : (c.kind === 'occ' && c.who !== 'family' ? '職災就醫免部分負擔，無可補金額（未使用職災門診單者才適用）' : '請先填「已付健保部分負擔」金額');

  const ITEMS = [
    /* ═════ 勞保局：職業災害（災保法） ═════ */
    { id: 'g-med', src: 'gov', k: OCC, name: '職災醫療給付', applies: () => true,
      when: '職業傷病就醫', calc: '免部分負擔；住院膳食費 30 日內補助半數', term: '自墊核退 6 個月',
      amount: c => (+c.copay > 0 ? '可申請核退已付部分負擔' : '免部分負擔，住院膳食費 30 日內補助半數'),
      due: (c, x) => (+c.copay > 0 ? { d: x.addM(x.out || x.acc, 6), t: '自墊費用核退：門診或出院後 6 個月內' } : { d: null, t: '就醫時出示職業傷病門診單／住院申請書' }),
      docs: ['職業傷病門診單／住院申請書', '醫療費用收據正本（申請核退時）'] },
    { id: 'g-sick', src: 'gov', k: OCC, name: '職災傷病給付', applies: (c, x) => x.days > 3,
      when: '不能工作超過 3 天（不限住院）', calc: '前 2 個月 100%，之後 70% 月投保薪資，最長 2 年', term: '5 年',
      amount: (c, x) => x.sick, due: (c, x) => ({ d: x.addY(x.addD(x.acc, 3), 5), t: '請求權 5 年；建議每半個月申請一次' }),
      docs: ['傷病給付申請書及給付收據（投保單位蓋章）', '傷病診斷書（載明不能工作期間）', '職業災害證明文件（事故經過、目擊證明）', '存摺封面影本'] },
    { id: 'g-dis', src: 'gov', k: OCC, name: '職災失能給付', applies: c => c.dis,
      when: '永久失能', calc: '年金 70%／50%／20% 或一次金', term: '5 年',
      amount: () => '依失能等級核定（年金 70%／50%／20% 或一次金）',
      due: (c, x) => ({ d: x.addY(x.disd || x.out || x.acc, 5), t: '請求權 5 年，自診斷失能日起' }),
      docs: ['失能診斷書', '相關檢查報告（X 光、MRI 等）', '存摺封面影本'] },
    { id: 'g-death', src: 'gov', k: OCC, name: '職災喪葬津貼＋遺屬年金／一次金', applies: c => c.death,
      when: '因職災身故', calc: '喪葬 5 個月＋遺屬年金 50%', term: '5 年',
      amount: (c, x) => x.ins * 5, note: (c, x) => `喪葬津貼 5 個月；遺屬年金另按月 ${x.money(x.ins * 0.5)} 起（依眷屬加計）`,
      due: (c, x) => ({ d: x.addY(x.dth || x.acc, 5), t: '請求權 5 年' }),
      docs: ['死亡證明書', '除戶戶籍謄本', '遺屬戶籍資料', '殯葬費收據（喪葬津貼）'] },

    /* ═════ 勞保局：非職災（勞保條例普通事故） ═════ */
    { id: 'n-sick', src: 'gov', k: NON, name: '普通傷病補助費', applies: c => c.hosp,
      when: '因普通傷病「住院」不能工作，未取得原有薪資', calc: '住院第 4 日起，月投保薪資半數；最長 6 個月，年資滿 1 年者 1 年', term: '5 年',
      elig: (c, x) => x.hospDays <= 3 ? '住院未超過 3 天，無給付日數（出院後在家療養不給付）' : '',
      amount: (c, x) => nsick(c, x),
      note: (c, x) => `住院 ${x.hospDays} 天，給付 ${nsickDays(c, x)} 天 × 日額 ${x.money(lab(c) / 60)}（勞保投保薪資上限 ${CFG.laborMax.toLocaleString()}）${insY(c) ? '' : '；未填勞保年資，以最長 6 個月計'}`,
      due: (c, x) => ({ d: x.addY(x.addD(x.admit || x.acc, 3), 5), t: '請求權 5 年；可線上申請' }),
      docs: ['普通傷病給付申請書及給付收據', '住院診斷書（載明住院起訖）', '存摺封面影本'] },
    { id: 'n-dis', src: 'gov', k: NON, name: '普通失能給付', applies: c => c.dis,
      when: '治療後症狀固定，經診斷永久失能', calc: '終身無工作能力：年金＝月投保薪資×年資×1.55%（最低 4,000）；其他：失能一次金依等級', term: '5 年',
      amount: c => insY(c) ? `年金約 ${Math.round(Math.max(4000, lab(c) * insY(c) * 0.0155)).toLocaleString()} 元／月（終身無工作能力時），或依等級領一次金` : '依失能等級核定（請填勞保年資以估算年金）',
      note: () => '年金另有眷屬加發每人 25%，最多 50%',
      due: (c, x) => ({ d: x.addY(x.disd || x.out || x.acc, 5), t: '請求權 5 年，自診斷失能日起' }),
      docs: ['失能給付申請書', '失能診斷書', '相關檢查報告', '存摺封面影本'] },
    { id: 'n-death', src: 'gov', k: NON, name: '本人死亡給付（喪葬津貼＋遺屬年金）', applies: c => c.death,
      when: '在保期間非因職災身故', calc: '喪葬津貼 5 個月；遺屬年金＝月投保薪資×年資×1.55%（最低 3,000）', term: '5 年',
      amount: c => lab(c) * 5,
      note: c => `喪葬津貼 5 個月（無符合條件遺屬時，支出殯葬費者領 10 個月）；遺屬年金${insY(c) ? `約 ${Math.round(Math.max(3000, lab(c) * insY(c) * 0.0155)).toLocaleString()} 元／月` : '依年資計'}，眷屬加發 25%～50%；98 年前有年資者可改選遺屬津貼一次金`,
      due: (c, x) => ({ d: x.addY(x.dth || x.acc, 5), t: '請求權 5 年' }),
      docs: ['死亡給付申請書', '死亡證明書', '除戶戶籍謄本', '遺屬戶籍謄本', '殯葬費收據'] },
    { id: 'n-fam', src: 'gov', k: ALL, who: 'family', name: '家屬死亡喪葬津貼', applies: c => c.death,
      when: '同仁在保期間，父母、配偶或子女死亡', calc: '父母、配偶 3 個月；子女滿 12 歲 2.5 個月、未滿 12 歲 1.5 個月', term: '5 年',
      elig: c => c.rel === 'grand' ? '祖父母不在勞保家屬喪葬津貼範圍' : '',
      amount: c => lab(c) * ({ spouse: 3, parent: 3, child12: 2.5, child: 1.5 }[c.rel] || 0),
      due: (c, x) => ({ d: x.addY(x.dth || x.acc, 5), t: '請求權 5 年' }),
      docs: ['家屬死亡給付申請書', '家屬死亡證明書', '載有死亡日期及親屬關係的戶籍謄本', '存摺封面影本'] },

    /* ═════ 雇主 ═════ */
    { id: 'e-wage', src: 'emp', k: OCC, name: '原領工資補償（扣除傷病給付後差額）', applies: (c, x) => x.days > 0,
      when: '職災醫療期間不能工作', calc: '原領工資 − 災保傷病給付', term: '依發薪',
      amount: (c, x) => Math.max(0, x.wage / 30 * x.days - x.sick),
      note: (c, x) => `含前 3 日工資 ${x.money(x.wage / 30 * Math.min(x.days, 3))}；勞保局傷病給付可抵充`,
      due: () => ({ d: null, t: '依發薪週期給付' }), docs: ['公傷病假單（附診斷書）', '工資補償與抵充明細'] },
    { id: 'e-death', src: 'emp', k: OCC, name: '死亡補償（5＋40 個月平均工資）', applies: c => c.death,
      when: '因職災身故', calc: '45 個月平均工資（可抵充）', term: '3 日／15 日',
      amount: (c, x) => x.wage * 45, note: () => '勞保局喪葬津貼、遺屬給付可抵充，實付金額需扣除',
      due: () => ({ d: null, t: '喪葬費死亡後 3 日內、死亡補償 15 日內（勞基法施行細則 33 條）' }), docs: ['抵充計算明細', '家屬領款收據'] },
    { id: 'e-sick', src: 'emp', k: NON, name: '普通傷病假半薪（扣除勞保給付後差額）', applies: (c, x) => x.days > 0,
      when: '普通傷病請病假', calc: '一年內 30 日內工資折半；勞保普通傷病給付未達半薪者，雇主補足', term: '依發薪',
      amount: (c, x) => empSick(c, x),
      note: (c, x) => `以本年度未請過病假估算，前 ${Math.min(x.days, 30)} 天半薪；超過 30 天的病假雇主依法可不給薪（公司另有優於法令之規定者從其規定）`,
      due: () => ({ d: null, t: '依發薪週期給付' }), docs: ['病假單（附診斷證明）'] },
    { id: 'e-leave', src: 'emp', k: NON, name: '病假期限與留職停薪', applies: (c, x) => x.days > 30,
      when: '病假超過 30 天', calc: '住院傷病假 2 年內合計 1 年；逾期得申請留職停薪最長 1 年', term: '—',
      amount: () => '權益提醒（無金額）',
      note: () => '未住院 1 年內合計 30 日；住院與未住院 2 年內合計不得超過 1 年；癌症門診治療視同住院',
      due: () => ({ d: null, t: '屆期前與同仁確認是否申請留職停薪' }), docs: ['留職停薪申請書（如需）'] },

    /* ═════ 福委會：同仁本人 ═════ */
    { id: 'w-disab', src: 'wel', k: OCC, name: '同仁因公殘廢慰問金', applies: c => c.dis, amount: () => 10000,
      when: '因公致永久失能', calc: '10,000', term: '出院後 1 個月',
      due: (c, x) => ({ d: x.addM(x.out || x.acc, 1), t: x.out ? '出院後 1 個月內' : '傷害可立即判定者，事故後即可申請' }),
      docs: ['公立或勞保醫院殘廢（失能）診斷書', '付款請示單'], note: () => '由單位主管親自代表公司發給' },
    { id: 'w-major', src: 'wel', k: ALL, name: '重大傷病救助', applies: c => c.major,
      when: '健保重大傷病（同仁本人）', calc: '醫藥費 ≥40 萬補 10 萬，未滿補 1/4', term: '出院後 3 個月',
      elig: (c, x) => x.tenureM < 6 ? '須在職滿半年' : pumpYear(c, x),
      amount: c => +c.majorFee >= 400000 ? 100000 : Math.round((+c.majorFee || 0) / 4),
      note: () => '一年內同一傷病上限 10 萬；診斷書費等非醫療費用需扣除',
      due: (c, x) => ({ d: x.addM(x.out || x.acc, 3), t: '出院後 3 個月內' }),
      docs: ['醫院診斷書（重大傷病）', '醫藥費收據影本', '申請書'] },
    { id: 'w-med', src: 'wel', k: ALL, name: '醫療補助（健保部分負擔）', applies: c => c.hosp,
      when: '住院（同仁本人）', calc: '收據上健保部分負擔全額，年上限 3 萬', term: '出院後 3 個月',
      elig: copayElig, amount: c => Math.min(+c.copay || 0, 30000),
      note: () => '住院前後相連一天的門診部分負擔可併計；健保不給付項目不補助',
      due: (c, x) => ({ d: x.addM(x.out || x.acc, 3), t: '出院後 3 個月內' }),
      docs: ['醫療補助申請書（一式三聯）', '診斷證明書', '住院費用收據影本（正本供人事查驗核章）'] },
    { id: 'w-family', src: 'wel', k: ALL, name: '家庭扶助', applies: c => c.hosp || c.dis || c.kind !== 'occ',
      when: '傷病請「無薪病假」且家庭生活陷於困境', calc: '無薪病假每滿 1 個月給半個月薪資，同一傷病最多 2 個月（4 次）', term: '每滿 1 個月申請',
      elig: (c, x) => c.kind === 'occ' ? '限「無薪病假」期間；職災公傷病假由雇主照原領工資補償，通常不適用'
        : x.tenureM < 12 ? '須在職滿一年' : x.days <= 60 ? '病假未超過 60 天：前 30 天為半薪病假，之後無薪病假須滿 1 個月才可申請' : '',
      amount: (c, x) => { const n = Math.min(4, Math.floor(Math.max(0, x.days - 30) / 30)); return n ? `最多 ${x.money(n * x.wage / 2)}（${n} 次半薪，須審核家庭困境條件，未計入合計）` : '無薪病假未滿 1 個月'; },
      note: () => '須扶養 70 歲以上（祖）父母、高中職以下子女或身障直系親屬，家庭經濟主要靠同仁一人，且除自住外無其他不動產；薪資基準為本俸＋一般職貼（以原領工資估算）',
      due: () => ({ d: null, t: '無薪病假每滿 1 個月申請，或期滿一併申請' }),
      docs: ['醫院診斷書', '戶籍謄本', '身心障礙證明（如適用）', '簽呈（說明家庭狀況）'] },
    { id: 'w-dduty', src: 'wel', k: OCC, name: '因公死亡慰問金', applies: c => c.death, amount: () => 100000,
      when: '因公身故', calc: '100,000', term: '事後補件',
      due: () => ({ d: null, t: '主管親送，事後補件' }),
      docs: ['訃文或除名戶口謄本（全戶）影本', '家屬親筆簽名收據正本', '家屬身分證影本'] },
    { id: 'w-djob', src: 'wel', k: ALL, name: '在職死亡慰問金', applies: c => c.death, amount: () => 30000,
      when: '在職身故', calc: '30,000', term: '事後補件',
      note: c => c.kind === 'occ' ? '能否與「因公死亡慰問金」併領：待人資確認' : '',
      due: () => ({ d: null, t: '主管親送，事後補件' }), docs: ['訃文或除名戶口謄本（全戶）影本', '家屬親筆簽名收據正本', '家屬身分證影本'] },
    { id: 'w-fun', src: 'wel', k: ALL, name: '喪葬奠儀（本人）', applies: c => c.death, elig: pumpYear, amount: () => 5000,
      when: '同仁本人身故', calc: '5,000', term: '出殯後 1 個月',
      due: (c, x) => ({ d: x.fun ? x.addM(x.fun, 1) : null, t: '死亡至出殯日後 1 個月內' }),
      docs: ['訃文或死亡證明或除戶戶籍謄本影本'] },

    /* ═════ 福委會：同仁家屬 ═════ */
    { id: 'w-fmed', src: 'wel', k: ALL, who: 'family', name: '家屬醫療補助（健保部分負擔）', applies: c => c.hosp,
      when: '配偶、父母、子女住院', calc: '健保部分負擔全額，同仁每年累計上限 3 萬', term: '出院後 3 個月',
      elig: (c, x) => famMedRel(c) || copayElig(c, x), amount: c => Math.min(+c.copay || 0, 30000),
      note: () => '同一傷病限一位同仁申請；養父母、養子女須戶籍登記滿 6 個月',
      due: (c, x) => ({ d: x.addM(x.out || x.acc, 3), t: '出院後 3 個月內' }),
      docs: ['醫療補助申請書（一式三聯）', '診斷證明書', '住院費用收據影本（正本供人事查驗核章）', '戶籍謄本或戶口名簿影本（證明親屬關係）'] },
    { id: 'w-fmajor', src: 'wel', k: ALL, who: 'family', name: '家屬重大傷病救助', applies: c => c.major,
      when: '配偶、父母、子女罹患重大傷病', calc: '醫藥費 ≥40 萬補 10 萬，未滿補 1/4', term: '出院後 3 個月',
      elig: (c, x) => famMedRel(c) || (x.tenureM < 6 ? '須在職滿半年' : pumpYear(c, x)),
      amount: c => +c.majorFee >= 400000 ? 100000 : Math.round((+c.majorFee || 0) / 4),
      note: () => '同一傷病限一位同仁申請；一年內上限 10 萬',
      due: (c, x) => ({ d: x.addM(x.out || x.acc, 3), t: '出院後 3 個月內' }),
      docs: ['醫院診斷書（重大傷病）', '醫藥費收據影本', '戶籍謄本', '申請書'] },
    { id: 'w-ffun', src: 'wel', k: ALL, who: 'family', name: '喪葬奠儀（家屬）', applies: c => c.death,
      when: '配偶、子女、父母、祖父母身故', calc: '5,000（同為同仁者可分別申請）', term: '出殯後 1 個月',
      elig: pumpYear, amount: () => 5000,
      due: (c, x) => ({ d: x.fun ? x.addM(x.fun, 1) : null, t: '死亡至出殯日後 1 個月內' }),
      docs: ['訃文或死亡證明或除戶戶籍謄本（全戶）影本', '親屬關係證明（如無法辨識）'] },
    { id: 'w-spouse', src: 'wel', k: ALL, who: 'family', name: '同仁配偶死亡慰問金', applies: c => c.death && c.rel === 'spouse',
      when: '法定配偶身故', calc: '30,000', term: '事後補件',
      elig: pumpYear, amount: () => 30000,
      due: () => ({ d: null, t: '主管親送，事後補件' }),
      docs: ['訃文或除名戶口謄本（全戶）影本', '同仁親筆簽名收據正本', '身分證影本'] },

    /* ═════ 團保（團體傷害保險：限意外，不保疾病） ═════ */
    { id: 'p-med', src: 'grp', k: ACC, name: '意外醫療（實支實付）', applies: c => +c.selfPay > 0,
      when: '意外受傷（職災或非職災皆可），有健保外自費醫療', calc: `每次事故上限 ${CFG.grpMedCap.toLocaleString()}`, term: '2 年',
      amount: c => Math.min(+c.selfPay || 0, CFG.grpMedCap),
      note: () => `補健保給付以外的實際醫療費，每次事故上限 ${CFG.grpMedCap.toLocaleString()} 元；受傷後 ${CFG.grpMedWindow} 天內就醫`,
      due: (c, x) => ({ d: x.addY(x.acc, 2), t: '保險法請求權 2 年' }),
      docs: ['理賠申請書', '診斷證明書', '醫療費用收據（自費明細）', '事故證明'] },
    { id: 'p-day', src: 'grp', k: ACC, name: '住院日額', applies: c => c.hosp,
      when: '意外受傷住院', calc: `${CFG.grpDaily.toLocaleString()}／日，最多 ${CFG.grpDailyMax} 日`, term: '2 年',
      amount: (c, x) => Math.min(x.hospDays, CFG.grpDailyMax) * CFG.grpDaily,
      note: (c, x) => `${x.hospDays} 天 × ${CFG.grpDaily.toLocaleString()} 元${x.hospDays > CFG.grpDailyMax ? `（以 ${CFG.grpDailyMax} 天計）` : ''}`,
      due: (c, x) => ({ d: x.addY(x.acc, 2), t: '保險法請求權 2 年' }),
      docs: ['理賠申請書', '診斷證明書（載明住院起訖）'] },
    { id: 'p-dis', src: 'grp', k: ACC, name: '失能保險金', applies: c => c.dis,
      when: '意外致失能', calc: '依失能等級比例', term: '2 年',
      amount: () => (CFG.grpDisab ? `最高 ${CFG.grpDisab.toLocaleString()} 元，依失能等級比例` : '保額待補'),
      due: (c, x) => ({ d: x.addY(x.disd || x.out || x.acc, 2), t: '保險法請求權 2 年' }),
      docs: ['理賠申請書', '失能診斷書'] },
    { id: 'p-death', src: 'grp', k: ACC, name: '身故保險金', applies: c => c.death,
      when: '意外身故', calc: '保額', term: '2 年',
      amount: () => CFG.grpDeath || '保額待補',
      due: (c, x) => ({ d: x.addY(x.dth || x.acc, 2), t: '保險法請求權 2 年' }),
      docs: ['理賠申請書', '死亡證明書', '除戶戶籍謄本', '受益人身分證明'] }
  ];
  ITEMS.forEach(i => { i.who = i.who || 'self'; });
  return { CFG, S, KIND, REL, ITEMS, version: 'H2G002 A2（2021.04.01）＋災保法＋勞保條例普通事故' };
})();
