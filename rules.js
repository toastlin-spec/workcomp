/* 職災補償規則檔 ─ 辦法修訂時只需改這個檔案
   依據：勞工職業災害保險及保護法（111.05.01 施行）、勞動基準法第 59 條、
         山隆通運 H2G002 同仁福利優惠實施辦法（A2 版，2021.04.01）、
         新光產險團體傷害保險（承辦提供之定稿摘要）
   每個項目：applies(c,x) 是否列入；elig(c,x) 不符資格時回傳原因字串；
            amount(c,x) 估算金額（數字或文字）；due(c,x) 截止日 {d:Date|null, t:說明} */
window.RULES = (() => {
  const CFG = {
    insMax: 72800,          // 災保月投保薪資上限
    grpMedCap: 10000,       // 團保 實支實付 每次事故上限
    grpMedWindow: 180,      // 團保 受傷後幾日內就醫
    grpDaily: 1000,         // 團保 住院日額
    grpDailyMax: 90,        // 團保 住院日額 每次傷害給付日數上限（以保單為準）
    grpDeath: null,         // 團保 身故保險金（待補，可在「設定」填）
    grpDisab: null          // 團保 失能保險金 最高額（待補，可在「設定」填）
  };
  const S = {
    gov: { name: '勞保局（災保）', short: '勞保局' },
    emp: { name: '雇主（勞基法 59 條）', short: '雇主' },
    wel: { name: '福委會（H2G002）', short: '福委會' },
    grp: { name: '團保（新光產險）', short: '團保' }
  };
  const pumpYear = (c, x) => c.role === 'pump' && x.tenureM < 12 ? '加油員須任職滿一年' : '';
  const ITEMS = [
    /* ───── 勞保局 ───── */
    { id: 'g-med', src: 'gov', name: '醫療給付', applies: () => true,
      amount: c => (+c.copay > 0 ? '可申請核退已付部分負擔' : '免部分負擔，住院膳食費 30 日內補助半數'),
      due: (c, x) => (+c.copay > 0 ? { d: x.addM(x.out || x.acc, 6), t: '自墊費用核退：門診或出院後 6 個月內' } : { d: null, t: '就醫時出示職業傷病門診單／住院申請書' }),
      docs: ['職業傷病門診單／住院申請書', '醫療費用收據正本（申請核退時）'] },
    { id: 'g-sick', src: 'gov', name: '傷病給付', applies: (c, x) => x.days > 3,
      amount: (c, x) => x.sick, due: (c, x) => ({ d: x.addY(x.addD(x.acc, 3), 5), t: '請求權 5 年；建議每半個月申請一次' }),
      docs: ['傷病給付申請書及給付收據（投保單位蓋章）', '傷病診斷書（載明不能工作期間）', '職業災害證明文件（事故經過、目擊證明）', '存摺封面影本'] },
    { id: 'g-dis', src: 'gov', name: '失能給付', applies: c => c.dis,
      amount: () => '依失能等級核定（年金 70%／50%／20% 或一次金）',
      due: (c, x) => ({ d: x.addY(x.disd || x.out || x.acc, 5), t: '請求權 5 年，自診斷失能日起' }),
      docs: ['失能診斷書', '相關檢查報告（X 光、MRI 等）', '存摺封面影本'] },
    { id: 'g-death', src: 'gov', name: '喪葬津貼＋遺屬年金／一次金', applies: c => c.death,
      amount: (c, x) => x.ins * 5, note: (c, x) => `喪葬津貼 5 個月；遺屬年金另按月 ${x.money(x.ins * 0.5)} 起（依眷屬加計）`,
      due: (c, x) => ({ d: x.addY(x.dth || x.acc, 5), t: '請求權 5 年' }),
      docs: ['死亡證明書', '除戶戶籍謄本', '遺屬戶籍資料', '殯葬費收據（喪葬津貼）'] },

    /* ───── 雇主 ───── */
    { id: 'e-wage', src: 'emp', name: '原領工資補償（扣除傷病給付後差額）', applies: (c, x) => x.days > 0,
      amount: (c, x) => Math.max(0, x.wage / 30 * x.days - x.sick),
      note: (c, x) => `含前 3 日工資 ${x.money(x.wage / 30 * Math.min(x.days, 3))}；勞保局傷病給付可抵充`,
      due: () => ({ d: null, t: '依發薪週期給付' }), docs: ['公傷病假單（附診斷書）', '工資補償與抵充明細'] },
    { id: 'e-death', src: 'emp', name: '死亡補償（5＋40 個月平均工資）', applies: c => c.death,
      amount: (c, x) => x.wage * 45, note: () => '勞保局喪葬津貼、遺屬給付可抵充，實付金額需扣除',
      due: () => ({ d: null, t: '喪葬費死亡後 3 日內、死亡補償 15 日內（勞基法施行細則 33 條）' }), docs: ['抵充計算明細', '家屬領款收據'] },

    /* ───── 福委會 ───── */
    { id: 'w-disab', src: 'wel', name: '同仁因公殘廢慰問金', applies: c => c.dis, amount: () => 10000,
      due: (c, x) => ({ d: x.addM(x.out || x.acc, 1), t: x.out ? '出院後 1 個月內' : '傷害可立即判定者，事故後即可申請' }),
      docs: ['公立或勞保醫院殘廢（失能）診斷書', '付款請示單'], note: () => '由單位主管親自代表公司發給' },
    { id: 'w-major', src: 'wel', name: '重大傷病救助', applies: c => c.major,
      elig: (c, x) => x.tenureM < 6 ? '須在職滿半年' : pumpYear(c, x),
      amount: (c, x) => +c.majorFee >= 400000 ? 100000 : Math.round((+c.majorFee || 0) / 4),
      note: () => '醫藥費 ≥40 萬補 10 萬，未滿補 1/4；一年內同一傷病上限 10 萬',
      due: (c, x) => ({ d: x.addM(x.out || x.acc, 3), t: '出院後 3 個月內' }),
      docs: ['醫院診斷書（重大傷病）', '醫藥費收據影本', '申請書'] },
    { id: 'w-med', src: 'wel', name: '醫療補助（健保部分負擔）', applies: c => c.hosp,
      elig: (c, x) => (+c.copay > 0 ? (+c.copay < 500 ? '核定金額低於 500 元不得申請' : pumpYear(c, x)) : '職災就醫免部分負擔，無可補金額（未使用職災門診單者才適用）'),
      amount: c => Math.min(+c.copay || 0, 30000),
      due: (c, x) => ({ d: x.addM(x.out || x.acc, 3), t: '出院後 3 個月內' }),
      docs: ['醫療補助申請書（一式三聯）', '診斷證明書', '住院費用收據影本（正本供人事查驗核章）'] },
    { id: 'w-family', src: 'wel', name: '家庭扶助', applies: c => c.hosp || c.dis,
      elig: () => '限「無薪病假」期間；職災公傷病假由雇主照原領工資補償，通常不適用',
      amount: () => 0, due: () => ({ d: null, t: '—' }), docs: [] },
    { id: 'w-dduty', src: 'wel', name: '因公死亡慰問金', applies: c => c.death, amount: () => 100000,
      due: () => ({ d: null, t: '主管親送，事後補件' }),
      docs: ['訃文或除名戶口謄本（全戶）影本', '家屬親筆簽名收據正本', '家屬身分證影本'] },
    { id: 'w-djob', src: 'wel', name: '在職死亡慰問金', applies: c => c.death, amount: () => 30000,
      note: () => '能否與「因公死亡慰問金」併領：待人資確認',
      due: () => ({ d: null, t: '主管親送，事後補件' }), docs: ['同上（訃文、收據、身分證影本）'] },
    { id: 'w-fun', src: 'wel', name: '喪葬奠儀（本人）', applies: c => c.death, elig: pumpYear, amount: () => 5000,
      due: (c, x) => ({ d: x.fun ? x.addM(x.fun, 1) : null, t: '死亡至出殯日後 1 個月內' }),
      docs: ['訃文或死亡證明或除戶戶籍謄本影本'] },

    /* ───── 團保 ───── */
    { id: 'p-med', src: 'grp', name: '意外醫療（實支實付）', applies: c => +c.selfPay > 0,
      amount: c => Math.min(+c.selfPay || 0, CFG.grpMedCap),
      note: () => `補健保給付以外的實際醫療費，每次事故上限 ${CFG.grpMedCap.toLocaleString()} 元；受傷後 ${CFG.grpMedWindow} 天內就醫`,
      due: (c, x) => ({ d: x.addY(x.acc, 2), t: '保險法請求權 2 年' }),
      docs: ['理賠申請書', '診斷證明書', '醫療費用收據（自費明細）', '事故證明'] },
    { id: 'p-day', src: 'grp', name: '住院日額', applies: c => c.hosp,
      amount: (c, x) => Math.min(x.hospDays, CFG.grpDailyMax) * CFG.grpDaily,
      note: (c, x) => `${x.hospDays} 天 × ${CFG.grpDaily.toLocaleString()} 元${x.hospDays > CFG.grpDailyMax ? `（以 ${CFG.grpDailyMax} 天計）` : ''}`,
      due: (c, x) => ({ d: x.addY(x.acc, 2), t: '保險法請求權 2 年' }),
      docs: ['理賠申請書', '診斷證明書（載明住院起訖）'] },
    { id: 'p-dis', src: 'grp', name: '失能保險金', applies: c => c.dis,
      amount: () => (CFG.grpDisab ? `最高 ${CFG.grpDisab.toLocaleString()} 元，依失能等級比例` : '保額待補'),
      due: (c, x) => ({ d: x.addY(x.disd || x.out || x.acc, 2), t: '保險法請求權 2 年' }),
      docs: ['理賠申請書', '失能診斷書'] },
    { id: 'p-death', src: 'grp', name: '身故保險金', applies: c => c.death,
      amount: () => CFG.grpDeath || '保額待補',
      due: (c, x) => ({ d: x.addY(x.dth || x.acc, 2), t: '保險法請求權 2 年' }),
      docs: ['理賠申請書', '死亡證明書', '除戶戶籍謄本', '受益人身分證明'] }
  ];
  return { CFG, S, ITEMS, version: 'H2G002 A2（2021.04.01）＋災保法' };
})();
