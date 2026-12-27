/**
 * board_game v3 — 登入 UID、云端逐日活跃度、勋章圈数、自动投掷、倍数骰子等
 * v3.4：论坛抓取按本机日期锁定活动区间；非活动期输入 SSTM 解锁自选日期；签到按钮文案调整
 * v3.5：主画面可纵向滚动，窄宽度/矮视窗下可滚动到「更新/存档/读档」按钮
 * v3.6：每日签到成功改为游戏风格弹窗，显示已经成功签到+领取金币
 * v3.7：修正论坛抓取部分兑换后重复累计；免费转盘需当日新手保护区回复5次；签到云端记录；机会/命运落点再触发；勋章奖不并发节操羽毛；富豪榜云端排行；成就扩充折叠；玩家进度完整奖励记录
 * v3.8：转盘支持1/5/10/全额金币连转；成就独立按鈕與高難度/低金幣/勳章獎勵；雲端獎勵名稱中文化
 * v3.9：修正機會/命運格 NaN 顯示；凍結/任務狀態持久化防 F5/重登規避；登入記住但不自動登入，新增登出
 * v3.10：成就名稱移除(高難度)備註；簽到成就最高30天；節操/羽毛增加多階段成就
 * v3.11：簽到成就追加14天
 * v3.12：追加5種成就系列（探索/存款/持幣/骰子收藏/綜合），獎勵含各面骰子、保暖符、平安符
 * v3.30：追加命運/機會/獎勵格觸發次數成就（各3階段）
 * v3.34：新手引导改为交互式手把手分步高亮（等待点击后继续）
 */
(function(){
  'use strict';
  var BG_V3_VERSION = 'v3.34';
  var BG_ACTIVITY_SHEET = '大富翁返乡活跃度';
  var BG_LOGIN_UID_KEY = 'boardGameLoginUid_v1';
  var BG_LOGIN_ID_UID_MAP = 'boardGameIdUidMap_v1';
  var BG_SAVE_XLSX_PASSWORD = 'sstm';
  var FORUM_FETCH_MS_BG = 90000;
  var SEISO_CAP = 5000, FEATHER_CAP = 2000;
  var LAP_MILESTONES = [5, 15, 30, 45, 60, 75, 90];
  var BG_SPRITE_XLSX = 'images/IMG.xlsx';
  // 5 的倍数圈切换背景；第 0~4 圈使用最后一张，之后按列表循环。
  var LAP_BACKGROUNDS = [
    'https://s.sstmlt.com/img/2026/11/08/-44854bc05d890d30b.jpeg',
    'https://s.sstmlt.com/img/2026/11/08/-88040a899d9f3756b.jpeg',
    'https://s.sstmlt.com/img/2026/11/08/-77c789eae06c51577.jpeg',
    'https://s.sstmlt.com/img/2026/11/08/-310791c03e57aaf00.jpeg',
    'https://s.sstmlt.com/img/2026/11/08/-15d5225fe1396c58a.jpeg',
    'https://s.sstmlt.com/img/2026/11/08/-57a4f165d890e02da.jpeg',
    'https://s.sstmlt.com/img/2026/11/08/-95df98e910aeda77a.jpeg',
    'https://s.sstmlt.com/img/2026/11/08/-6d56d7ceef0656cd6.jpeg'
  ];
  var LAP_BACKGROUND_INITIAL = LAP_BACKGROUNDS[LAP_BACKGROUNDS.length - 1];
  var _appliedLapBackground = '';
  var _preloadedLapBackgrounds = false;

  function todayISO(){ return new Date().toISOString().slice(0, 10); }
  function monthStartISO(){
    var n = new Date();
    return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-01';
  }
  function localDateISO_(d){
    if(!d && window.BG_TEST_TODAY && /^\d{4}-\d{2}-\d{2}$/.test(window.BG_TEST_TODAY)) return window.BG_TEST_TODAY;
    var n = d || new Date();
    // 固定用 UTC+8（避免玩家裝置時區不同）
    var t = new Date(n.getTime() + 8 * 3600000);
    return t.getUTCFullYear() + '-' + String(t.getUTCMonth() + 1).padStart(2, '0') + '-' + String(t.getUTCDate()).padStart(2, '0');
  }
  var BG_FETCH_PERIODS_ = [
    { start: '2026-11-23', end: '2026-12-23' },
    { start: '2026-12-24', end: '2027-01-24' }
  ];
  function getFetchPeriodRule_(){
    var today = localDateISO_();
    for(var i = 0; i < BG_FETCH_PERIODS_.length; i++){
      var p = BG_FETCH_PERIODS_[i];
      if(today >= p.start && today <= p.end) return { locked: true, start: p.start, end: p.end, today: today };
    }
    return { locked: false, today: today };
  }
  window.BG_getFetchPeriodRule_ = getFetchPeriodRule_;
  window.BG_localDateISO_ = localDateISO_;
  function getLoginUid_(){
    return String(localStorage.getItem(BG_LOGIN_UID_KEY) || G.forumUid || '').trim();
  }
  function saveLoginMap_(id, uid){
    if(!id || !uid) return;
    try{
      var map = JSON.parse(localStorage.getItem(BG_LOGIN_ID_UID_MAP) || '{}');
      map[id] = String(uid);
      localStorage.setItem(BG_LOGIN_ID_UID_MAP, JSON.stringify(map));
      localStorage.setItem(BG_LOGIN_UID_KEY, String(uid));
    }catch(e){}
  }

  G.forumUid = G.forumUid || getLoginUid_() || '';
  G.lap = G.lap || 0;
  G.forumRemainder = G.forumRemainder || { replies: 0, citations: 0 };
  G.manualEarnedSnap = G.manualEarnedSnap || null;
  G.forumCreditedByDay = G.forumCreditedByDay || {};
  G.medals = G.medals || { permCurrent: false, legacyChances: 0, letter30d: 0, current30d: 0, tentacle30d: 0, log: [] };
  if(G.medals.tentacle30d == null) G.medals.tentacle30d = 0;
  G.autoRoll = false;
  G.effectSkip = false;
  G.autoUseItems = false;
  G.diceMult = 1;
  G._ovAllowAutoSkip = false;
  G._v3Unlocked = G._v3Unlocked || { mult2: false, dice68: false, multHigh: false, dice1012: false };

  function _bgGasJsonp_(params, timeout){
    return new Promise(function(resolve, reject){
      var cb = 'bg_cb_' + Date.now() + '_' + Math.floor(Math.random() * 9999);
      var tid = setTimeout(function(){
        try{ delete window[cb]; }catch(e){}
        var sc = document.getElementById(cb + '_s'); if(sc) sc.remove();
        reject(new Error('timeout'));
      }, timeout || FORUM_FETCH_MS_BG);
      window[cb] = function(data){
        clearTimeout(tid);
        try{ delete window[cb]; }catch(e){}
        var sc = document.getElementById(cb + '_s'); if(sc) sc.remove();
        if(data && data.ok) resolve(data);
        else reject(new Error((data && data.error) || 'err'));
      };
      var qs = Object.keys(params).map(function(k){ return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]); }).join('&');
      var s = document.createElement('script');
      s.id = cb + '_s';
      s.src = GAS_URL + '?' + qs + '&callback=' + cb + '&_t=' + Date.now();
      s.onerror = function(){ clearTimeout(tid); try{ delete window[cb]; }catch(e){} s.remove(); reject(new Error('load_fail')); };
      document.head.appendChild(s);
    });
  }

  async function fetchActivityAll_(uid){
    if(!GAS_URL || !uid) return { sumR: 0, sumC: 0, rows: [], dayCount: 0 };
    try{
      var data = await _bgGasJsonp_({
        action: 'activity_fetch', uid: String(uid),
        startDate: '', endDate: '', sheet: BG_ACTIVITY_SHEET
      }, FORUM_FETCH_MS_BG);
      var rows = (data && data.rows) ? data.rows : [];
      // 合并本地已记账日（防止云端写入失败时重复累计）
      var localCredited = (G.forumCreditedByDay && typeof G.forumCreditedByDay === 'object') ? G.forumCreditedByDay : {};
      Object.keys(localCredited).forEach(function(d){
        var v = localCredited[d] || {};
        rows.push({ date: d, replies: parseInt(v.replies,10)||0, citations: parseInt(v.citations,10)||0 });
      });
      var sumR = 0, sumC = 0, dayCount = 0;
      rows.forEach(function(r){
        var d = String(r.date || '').slice(0, 10);
        if(!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
        sumR += parseInt(r.replies, 10) || 0;
        sumC += parseInt(r.citations, 10) || 0;
        dayCount++;
      });
      return { sumR: sumR, sumC: sumC, rows: rows, dayCount: dayCount };
    }catch(e){ return { sumR: 0, sumC: 0, rows: [], dayCount: 0 }; }
  }

  function mergeByDay_(fullByDay, cloudRows, startDate, endDate){
    var existing = {};
    (cloudRows || []).forEach(function(r){
      var d = String(r.date || '').slice(0, 10);
      if(!d) return;
      var rr = parseInt(r.replies, 10) || 0;
      var cc = parseInt(r.citations, 10) || 0;
      if(!existing[d]) existing[d] = { replies: rr, citations: cc };
      else { existing[d].replies = Math.max(existing[d].replies, rr); existing[d].citations = Math.max(existing[d].citations, cc); }
    });
    var netByDay = {}, skippedDates = [], updatedDates = [];
    var netR = 0, netC = 0;
    function enumerate_(s, e){
      var out = [], d = new Date(s + 'T12:00:00'), end = new Date(e + 'T12:00:00');
      while(d <= end){ out.push(d.toISOString().slice(0, 10)); d.setDate(d.getDate() + 1); }
      return out;
    }
    enumerate_(startDate, endDate).forEach(function(d){
      var scraped = fullByDay[d] || { replies: 0, citations: 0 };
      var cloud = existing[d];
      if(!cloud){
        if(scraped.replies || scraped.citations){
          netByDay[d] = { replies: scraped.replies, citations: scraped.citations };
          netR += scraped.replies; netC += scraped.citations;
        }
        return;
      }
      var dR = Math.max(0, scraped.replies - cloud.replies);
      var dC = Math.max(0, scraped.citations - cloud.citations);
      if(dR <= 0 && dC <= 0){ skippedDates.push(d); return; }
      netByDay[d] = { replies: Math.max(scraped.replies, cloud.replies), citations: Math.max(scraped.citations, cloud.citations) };
      netR += dR; netC += dC; updatedDates.push(d);
    });
    return { netByDay: netByDay, netR: netR, netC: netC, skippedDates: skippedDates, updatedDates: updatedDates };
  }

  function addMedalLog_(name, icon){
    G.medals.log.unshift({ name: name, icon: icon || '🏅', at: new Date().toISOString() });
    if(G.medals.log.length > 80) G.medals.log.length = 80;
    renderRewardPanel_();
    if(typeof logBoardRewardToGAS_ === 'function'){
      logBoardRewardToGAS_(name, 'medal', 1, (G.medals.log || []).length);
    }
  }

  function onLapComplete_(){
    G.lap = (G.lap || 0) + 1;
    var lap = G.lap;
    updateLapUI_();
    var parts = [];
    if(lap === 5 && !G.medals.permCurrent){
      G.medals.permCurrent = true;
      addMedalLog_('永久本期勋章', 'lap5');
      try{ if(typeof window.noteMGTotal_ === 'function') window.noteMGTotal_('medalCurrentPermanent', 1); }catch(e){}
      parts.push('🏅 恭喜抵達第 <b>5</b> 圈！獲得<strong>永久本期勳章</strong>。');
    }
    if(LAP_MILESTONES.indexOf(lap) >= 0 && lap !== 5){
      G.medals.legacyChances = (G.medals.legacyChances || 0) + 1;
      addMedalLog_('往期勋章兌換卷 +1', 'lap'+lap);
      parts.push('🎁 恭喜抵達第 <b>' + lap + '</b> 圈！獲得<strong>往期勋章兌換卷</strong>一張。');
    }
    if(lap >= 5 && lap % 5 === 0){
      shuffleBoardEffects_();
      parts.push('🎲 第 <b>' + lap + '</b> 圈：棋盤獎勵/懲罰格子已重新洗牌，數值也重新隨機（不改格子數量與類型）。');
    }
    if(lap === 5){
      G._v3Unlocked.mult2 = true;
      G._v3Unlocked.dice68 = true;
      parts.push('🔓 第 5 圈起：可使用骰子倍數 x2～x5；地圖新增出現 d6/d8。');
      updateMultUI_();
    }
    if(lap === 10){
      G._v3Unlocked.multHigh = true;
      G._v3Unlocked.dice1012 = true;
      parts.push('🔓 第 10 圈起：開放 x8/x10/x12/x15；地圖新增出現 d10/d12。');
      updateMultUI_();
    }
    if(parts.length){
      showV3Alert_('🎉 圈數里程碑', parts.join('<br><br>'));
    }
    saveV3State_();
  }

  function randInt_(min, max){
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function rewardParts_(cell){
    var text = String(cell.name || '').trim();
    var m = text.match(/^(节操|羽毛)\+(\d+)$/);
    if(!m) m = String(cell.desc || '').match(/(节操|羽毛)\+(\d+)/);
    if(!m) return null;
    return { kind: m[1], amount: parseInt(m[2], 10) || 0 };
  }

  function captureEffect_(cell){
    var eff = {
      type: cell.type, name: cell.name, desc: cell.desc,
      steps: cell.steps, freeze: cell.freeze, jump_to: cell.jump_to
    };
    if(cell.type === '奖励'){
      var rp = rewardParts_(cell);
      if(rp){
        eff.rewardKind = rp.kind;
        eff.rewardAmount = rp.amount;
        // 记录该类奖励最初设定的数值，后续减少时不能低于它。
        eff.rewardBase = parseInt(cell.rewardBase, 10) || rp.amount;
      }
    }
    return eff;
  }

  function applyEffect_(cell, eff){
    cell.type = eff.type; cell.name = eff.name; cell.desc = eff.desc;
    delete cell.steps; delete cell.freeze; delete cell.jump_to;
    delete cell.rewardKind; delete cell.rewardBase; delete cell.rewardAmount;
    if(eff.steps != null) cell.steps = eff.steps;
    if(eff.freeze != null) cell.freeze = eff.freeze;
    if(eff.jump_to != null) cell.jump_to = eff.jump_to;
    if(eff.type === '奖励' && eff.rewardKind){
      cell.rewardKind = eff.rewardKind;
      cell.rewardAmount = eff.rewardAmount;
      cell.rewardBase = eff.rewardBase;
    }
  }

  function tuneRewardEffect_(eff){
    if(eff.type !== '奖励' || !eff.rewardKind) return;
    var amount = parseInt(eff.rewardAmount, 10) || 0;
    var base = parseInt(eff.rewardBase, 10) || amount;
    var delta = [5, 10, 15, 20][randInt_(0, 3)];
    // 每 5 圈必定变化：还在初始值时只能增加；已经高于初始值时，增减各半。
    if(amount > base && Math.random() < 0.5) amount = Math.max(base, amount - delta);
    else amount = amount + delta;
    // 极端数据保护：确保本次数值确实发生变化。
    if(amount === (parseInt(eff.rewardAmount, 10) || 0)) amount += delta;
    eff.rewardAmount = amount;
    eff.name = eff.rewardKind + '+' + amount;
    eff.desc = '获得' + amount + eff.rewardKind;
  }

  function tuneHazardEffect_(eff){
    if(eff.type === '跳转' && eff.jump_to != null){
      var target = parseInt(eff.jump_to, 10) || 1;
      var maxTarget = BOARD.length - 1;
      var inc = randInt_(2, 8);
      // 未到最后一格时继续增加并封顶；已经在最后一格时按增加量绕回前面，保证数值必定变化。
      if(target >= maxTarget) target = ((target + inc - 1) % maxTarget) + 1;
      else target = Math.min(maxTarget, target + inc);
      eff.jump_to = target;
      eff.name = '跳→' + target;
      eff.desc = '跳到格子' + target;
    } else if(eff.type === '冻结'){
      var maxF = 1 + Math.floor(Math.max(0, parseInt(G.lap,10)||0) / 5);
      var freeze = randInt_(1, Math.max(1, maxF));
      eff.freeze = freeze;
      eff.name = '❄️ 冻结' + freeze;
      eff.desc = '冻结' + freeze + '回合（可用保暖符/回覆/引用解除）';
    }
  }

  function getBoardLayoutData_(){
    try{ if(typeof BOARD==='undefined') return null; return BOARD.map(function(c){ return {id:c.id, eff:captureEffect_(c)}; }); }catch(e){ return null; }
  }
  function applyBoardLayoutData_(arr){
    try{
      if(!Array.isArray(arr) || typeof BOARD==='undefined') return false;
      var byId = {};
      arr.forEach(function(it){ if(it && it.id!=null && it.eff) byId[String(it.id)] = it.eff; });
      var changed = false;
      BOARD.forEach(function(c){ var eff = byId[String(c.id)]; if(eff){ applyEffect_(c, eff); changed = true; } });
      return changed;
    }catch(e){ return false; }
  }
  function saveBoardLayout_(){
    try{
      if(!G.userId || typeof BOARD==='undefined') return;
      localStorage.setItem('bgame_board_layout_' + G.userId, JSON.stringify({v:1, lap:G.lap||0, at:Date.now(), layout:getBoardLayoutData_()}));
    }catch(e){}
  }
  function loadBoardLayout_(){
    try{
      if(!G.userId || typeof BOARD==='undefined') return false;
      var raw = localStorage.getItem('bgame_board_layout_' + G.userId);
      if(!raw) return false;
      var obj = JSON.parse(raw);
      var arr = obj && Array.isArray(obj.layout) ? obj.layout : null;
      if(!arr) return false;
      return applyBoardLayoutData_(arr);
    }catch(e){ return false; }
  }
  window.getBoardLayoutData_ = getBoardLayoutData_;
  window.applyBoardLayoutData_ = applyBoardLayoutData_;
  window.saveBoardLayout_ = saveBoardLayout_;
  window.loadBoardLayout_ = loadBoardLayout_;

  function shuffleBoardEffects_(){
    var cells = BOARD.filter(function(c){ return c.id !== 0; });
    var effects = cells.map(captureEffect_);
    // Sattolo 洗牌：生成一个循环置换，保证每个效果都移动到别的格子，不会原地不动。
    for(var i = effects.length - 1; i > 0; i--){
      var j = Math.floor(Math.random() * i);
      var tmp = effects[i]; effects[i] = effects[j]; effects[j] = tmp;
    }
    effects.forEach(function(eff){
      tuneRewardEffect_(eff);
      tuneHazardEffect_(eff);
    });
    cells.forEach(function(c, i){ applyEffect_(c, effects[i]); });
    try{ saveBoardLayout_(); }catch(e){}
    try{ if(typeof saveV3State_==='function') saveV3State_(); }catch(e){}
    if(document.getElementById('screen-main').classList.contains('active')){
      buildBoard(); hlCell(G.pos); charMove(G.pos, true);
    }
  }

  function rollRewardDiceDrop_(){
    if(G.lap < 5) return '';
    var r = Math.random(), t = 0;
    if(G.lap >= 10 && r < 0.06) t = 10;
    else if(G.lap >= 10 && r < 0.11) t = 12;
    else if(r < 0.1) t = 6;
    else if(r < 0.18) t = 8;
    if(!t) return '';
    G.dice = G.dice || {};
    G.dice[t] = (G.dice[t] || 0) + 1;
    if(typeof updateDiceUI === 'function') updateDiceUI();
    try{ saveBalance(); }catch(e){}
    try{ if(typeof saveV3State_==='function') saveV3State_(); }catch(e){}
    return '🎁 奖励掉落：d' + t + ' ×1';
  }

  function countBackpack_(type){
    return G.backpack.filter(function(i){ return i.type === type; }).length;
  }
  function addWarmthCharm_(){
    G.backpack.push({ type: 'warmth', name: '保暖符' });
    updateBackpackBtn(); syncBackpack(); renderWarmthBar_();
  }

  function lapsCrossedOnJump_(from, to){
    if(from === to) return 0;
    if(to === 0) return 1;
    if(from > to && (from - to) >= Math.floor(BOARD.length / 2)) return 1;
    return 0;
  }
  function recordLapsOnJump_(from, to){
    var n = lapsCrossedOnJump_(from, to);
    for(var i = 0; i < n; i++) onLapComplete_();
  }

  function tryAutoUsePeaceOnPenalty_(){
    if(!G.autoUseItems || !G.effectSkip || !G.autoRoll) return false;
    if(typeof countBackpackPeace_ !== 'function' || countBackpackPeace_() <= 0) return false;
    return usePeaceCharm_();
  }

  function tryAutoUnfreeze_(){
    if(G.frozen <= 0) return false;
    if(G.autoUseItems && countBackpack_('warmth') > 0){
      var idx = G.backpack.findIndex(function(i){ return i.type === 'warmth'; });
      if(idx >= 0){ G.backpack.splice(idx, 1); G.frozen = Math.max(0, G.frozen - 1); }
      updateBackpackBtn(); syncBackpack(); renderWarmthBar_(); setMsg('自动使用保暖符解冻'); return true;
    }
    var remR = G.forumRemainder.replies || 0, remC = G.forumRemainder.citations || 0;
    if(remR >= 5){ G.forumRemainder.replies = remR - 5; G.frozen = Math.max(0, G.frozen - 1); updateForumRemainderUI_(); setMsg('自动消耗 5 回复解冻'); return true; }
    if(remC >= 1){ G.forumRemainder.citations = remC - 1; G.frozen = Math.max(0, G.frozen - 1); updateForumRemainderUI_(); setMsg('自动消耗 1 被引用解冻'); return true; }
    return false;
  }

  function updateForumRemainderUI_(){
    var el = document.getElementById('bg-forum-remainder');
    if(!el) return;
    var r = G.forumRemainder.replies || 0, c = G.forumRemainder.citations || 0;
    el.textContent = (r || c) ? ('未兑换：回复 ' + r + ' · 被引用 ' + c) : '';
    el.style.display = (r || c) ? 'block' : 'none';
  }

  function renderWarmthBar_(){
    if(typeof updateBackpackBtn === 'function') updateBackpackBtn();
  }

  function renderRewardPanel_(){
    var list = document.getElementById('bg-reward-list');
    if(!list) return;
    var chips = [];
    chips.push('节操' + (G.rewards.seiso || 0));
    chips.push('羽毛' + (G.rewards.feather || 0));
    if(G.medals.permCurrent) chips.push('🏅永久本期');
    if(G.medals.legacyChances) chips.push('往期×' + G.medals.legacyChances);
    if(G.medals.current30d) chips.push('本期30天' + G.medals.current30d);
    if(G.medals.letter30d) chips.push('字母30天' + G.medals.letter30d);
    chips.push('第' + (G.lap || 0) + '圈');
    (G.medals.log || []).slice(0, 4).forEach(function(x){
      var name = String((x && x.name) || '');
      // 永久本期已由摘要 chip 顯示，避免重複（含舊雲端資料）
      if(G.medals.permCurrent && /永久本期/.test(name)) return;
      chips.push(((x && x.icon) || '') + name.slice(0, 8));
    });
    // 去重（保序），避免舊資料/重複 log 造成同一標籤顯示兩次
    var _seenChip = Object.create(null);
    chips = chips.filter(function(t){ var k=String(t); if(_seenChip[k]) return false; _seenChip[k]=1; return true; });
    list.innerHTML = chips.map(function(t){
      return '<span class="bg-rw-chip">' + t + '</span>';
    }).join('');
    var fl = document.getElementById('bg-reward-text');
    if(fl) fl.textContent = '节操 ' + (G.rewards.seiso || 0) + ' · 羽毛 ' + (G.rewards.feather || 0);
  }

  function lapBackgroundUrl_(lap){
    lap = Math.max(0, parseInt(lap, 10) || 0);
    if(lap < 5) return LAP_BACKGROUND_INITIAL;
    var index = Math.floor(lap / 5) - 1;
    return LAP_BACKGROUNDS[index % LAP_BACKGROUNDS.length];
  }

  function preloadLapBackgrounds_(){
    if(_preloadedLapBackgrounds) return;
    _preloadedLapBackgrounds = true;
    LAP_BACKGROUNDS.forEach(function(url){
      try{ var img = new Image(); img.src = url; }catch(e){}
    });
  }

  function updateLapBackground_(){
    preloadLapBackgrounds_();
    var body = document.body;
    if(!body) return;
    var url = lapBackgroundUrl_(G.lap || 0);
    if(_appliedLapBackground === url) return;
    _appliedLapBackground = url;
    body.style.backgroundImage = 'url("' + url + '")';
    body.style.backgroundSize = 'cover';
    body.style.backgroundPosition = 'center center';
    body.style.backgroundRepeat = 'no-repeat';
    body.style.backgroundAttachment = 'fixed';
    body.style.backgroundColor = '#0f0c29';
  }

  function updateLapUI_(){
    var el = document.getElementById('p-lap');
    if(el) el.textContent = '第 ' + (G.lap || 0) + ' 圈';
    updateLapBackground_();
  }

  function updateMultUI_(){
    var sel = document.getElementById('dice-mult-select');
    if(!sel) return;
    Array.prototype.forEach.call(sel.options, function(opt){
      var v = parseInt(opt.value, 10);
      var ok = v === 1;
      if(v >= 2 && v <= 5) ok = G.lap >= 5;
      if(v >= 8) ok = G.lap >= 10;
      opt.disabled = !ok;
      opt.hidden = !ok && v > 1;
    });
    if(sel.selectedOptions[0] && sel.selectedOptions[0].disabled){ sel.value = '1'; G.diceMult = 1; }
    var row = document.getElementById('dice-mult-row');
    if(row) row.style.display = G.lap >= 5 ? 'flex' : 'none';
  }

  function applyLowFx_(){
    try{
      var on = !!G.lowFx;
      document.body.classList.toggle('lowfx', on);
      var cb = document.getElementById('chk-lowfx');
      if(cb) cb.checked = on;
    }catch(e){}
  }
  window.toggleLowFx_ = function(on){ G.lowFx = !!on; applyLowFx_(); try{ saveV3State_(); }catch(e){} };

  function saveV3State_(){
    if(!G.userId) return;
    try{
      localStorage.setItem('bgame_v3_' + G.userId, JSON.stringify({
        lap: G.lap, forumRemainder: G.forumRemainder,
        manualEarnedSnap: G.manualEarnedSnap, forumCreditedByDay: G.forumCreditedByDay, medals: G.medals,
        forumUid: G.forumUid, unlocked: G._v3Unlocked,
        frozen: G.frozen||0, frozenAt: G.frozenAt||0, frozenForumBaseline: G.frozenForumBaseline||null, pos: G.pos||0, dice: G.dice||{}, backpack: G.backpack||[],
        rewards: G.rewards||{seiso:0,feather:0}, rollCount: G.rollCount||0, moveCount: G.moveCount||0,
        pending: !!G.pending, autoRoll: !!G.autoRoll, effectSkip: !!G.effectSkip, autoUseItems: !!G.autoUseItems, lowFx: !!G.lowFx,
        diceMult: G.diceMult||1,
        forumTask: G.forumTask || null
      }));
    }catch(e){}
    if(typeof saveBoardV3ToGAS_ === 'function') saveBoardV3ToGAS_();
  }
  function loadV3State_(uid){
    try{
      var o = JSON.parse(localStorage.getItem('bgame_v3_' + uid) || 'null');
      if(!o) return;
      if(o.lap != null) G.lap = o.lap;
      if(o.forumRemainder) G.forumRemainder = o.forumRemainder;
      if(o.forumTask) G.forumTask = o.forumTask; else G.forumTask = null;
      if(o.manualEarnedSnap) G.manualEarnedSnap = o.manualEarnedSnap;
      if(o.forumCreditedByDay && typeof o.forumCreditedByDay === 'object') G.forumCreditedByDay = o.forumCreditedByDay;
      if(o.medals) G.medals = Object.assign(G.medals, o.medals);
      if(o.forumUid) G.forumUid = o.forumUid;
      if(o.unlocked) G._v3Unlocked = Object.assign(G._v3Unlocked, o.unlocked);
      if(o.frozen != null){
        var _fz = Math.max(0, parseInt(o.frozen,10)||0);
        var _fzMax = 1 + Math.floor(Math.max(0, parseInt((o.lap!=null?o.lap:G.lap),10)||0) / 5);
        if(_fz >= 99 && o.forumTask) G.frozen = 99;
        else if(_fz > _fzMax && _fz < 99) G.frozen = _fzMax;
        else G.frozen = _fz;
      }
      if(o.frozenAt != null) G.frozenAt = parseInt(o.frozenAt,10)||0;
      if(o.frozenForumBaseline && typeof o.frozenForumBaseline === 'object') G.frozenForumBaseline = o.frozenForumBaseline;
      if(o.pos != null && !isNaN(parseInt(o.pos,10))) G.pos = Math.max(0, Math.min((typeof BOARD!=='undefined'?BOARD.length-1:27), parseInt(o.pos,10)||0));
      if(o.dice && typeof o.dice === 'object') G.dice = Object.assign({}, G.dice, o.dice);
      if(Array.isArray(o.backpack)) G.backpack = o.backpack;
      if(o.rewards && typeof o.rewards === 'object') G.rewards = Object.assign({seiso:0,feather:0}, o.rewards);
      if(o.rollCount != null) G.rollCount = parseInt(o.rollCount,10)||0;
      if(o.moveCount != null) G.moveCount = parseInt(o.moveCount,10)||0;
      // 重新載入時不保留進行中的動畫鎖定，避免卡死；但保留凍結/任務狀態
      G.pending = false;
      if(o.autoRoll != null) G.autoRoll = !!o.autoRoll;
      if(o.effectSkip != null) G.effectSkip = !!o.effectSkip;
      if(o.autoUseItems != null) G.autoUseItems = !!o.autoUseItems;
      if(o.diceMult != null) G.diceMult = parseInt(o.diceMult,10)||1;
      try{ if(typeof sanitizeRuntimeState_==='function') sanitizeRuntimeState_('loadV3State_'); }catch(e){}
    }catch(e){}
    // 本機 v3 state 缺損時，從 MG 補回圈數，避免「0 圈 + 過去累積金幣」的偽狀態
    try{
      if(window.MG && (parseInt(G.lap,10)||0)===0 && !(typeof getImportOverride_==='function' && getImportOverride_())){
        var _mgLap = Math.max(parseInt(MG.lastLap,10)||0, (MG.stats&&parseInt(MG.stats.laps,10))||0, (MG.tasks&&parseInt(MG.tasks.laps,10))||0);
        if(_mgLap > 0) G.lap = _mgLap;
      }
    }catch(e){}
  }

  function showV3Alert_(title, html){
    return new Promise(function(resolve){
      var ov = document.getElementById('v3-alert-overlay');
      if(!ov){ alert(title); resolve(); return; }
      document.getElementById('v3-alert-title').textContent = title;
      document.getElementById('v3-alert-body').innerHTML = html;
      ov.style.display = 'flex';
      window._v3AlertResolve = resolve;
    });
  }
  window.closeV3Alert_ = function(){
    var ov = document.getElementById('v3-alert-overlay');
    if(ov) ov.style.display = 'none';
    if(window._v3AlertResolve){ window._v3AlertResolve(); window._v3AlertResolve = null; }
  };
  // 供 v3.3 金币/转盘模块等其它闭包调用页面内的统一弹窗。
  window.showV3Alert_ = showV3Alert_;

  var _tutorialSteps = [
    { title: '欢迎来到大富翁', body: '这是一份手把手的新手引导，会把主要按钮和功能逐一说明。<br>重点区域会用<span style="color:#FFD93D">金色框</span>标出来。<br><br>跟着提示点「下一步」即可。', target: '#board-wrap', hint: '点击「下一步」继续' },
    { title: '棋盘与角色', body: '中间是棋盘，角色会沿格子移动。<br>落到不同格子会触发效果（金币、道具、任务、机会/命运、冻结等）。<br>中央区域会显示当前位置与状态提示。', target: '#board-wrap', hint: '点击「下一步」继续' },
    { title: '状态栏', body: '这里显示：ID、当前格子/圈数、金币与净资产。<br>被冻结时会出现冻结提示；「登出」可切换账号。<br>点击未兑换库存提示可打开论坛更新/兑换。', target: '#player-bar', hint: '点击「下一步」继续' },
    { title: '选择骰子', body: '这里选择要使用的骰子（d4 / d6 / d8 / d10 / d12）。<br>不同骰子面数不同，可用数量来自论坛兑换或奖励。', target: '#dice-btn-row', hint: '点击「下一步」继续' },
    { title: '投掷数量与倍数', body: '「投掷数量」可一次投多个同类型骰子（依持有数量）。<br>「倍数」可放大本次前进步数（消耗对应倍数资源/规则以游戏内显示为准）。', target: '#roll-count-row', hint: '点击「下一步」继续' },
    { title: '投骰', body: '按 <b>🎲 投骰</b> 开始移动。<br>角色会按点数前进并触发落点格子效果。', target: '#roll-btn', waitFor: 'target', hint: '👉 可直接点击「🎲 投骰」试一次（或点下一步跳过）' },
    { title: '自动投掷与跳过', body: '「自动投掷」会连续投骰。<br>「效果跳过」可加快动画/结算表现。<br>「自动使用道具」会在符合条件时自动使用。', target: '#auto-roll-row', hint: '点击「下一步」继续' },
    { title: '银行 / 商店 / 转盘 / 任务', body: '<b>银行</b>：存取/管理金币。<br><b>商店</b>：购买道具。<br><b>转盘</b>：抽奖。<br><b>任务</b>：查看/完成任务。', target: '.ctrl-action-grid', hint: '点击「下一步」继续' },
    { title: '成就 / 排行 / 签到 / 玩法', body: '<b>成就</b>：查看达成进度与奖励。<br><b>排行</b>：查看排行榜。<br><b>签到</b>：每日签到领取奖励。<br><b>玩法</b>：查看省流教程与规则说明。', target: '.ctrl-action-grid', hint: '点击「下一步」继续' },
    { title: '更新与兑换', body: '<b>📡 更新</b>：读取论坛活跃度，兑换骰子/同步数据。<br><b>🎁 兑换</b>：打开兑换/未兑换库存处理。<br>建议先更新，再开始走格子。', target: '#bg-forum-update', hint: '点击「下一步」继续' },
    { title: '存档 / 读档 / 引导', body: '<b>📥 存档</b>：下载存档。<br><b>📤 读档</b>：读取存档恢复进度。<br><b>📖 引导</b>：可随时重看这份手把手引导。', target: '#bg-save-btn', hint: '点击「下一步」继续' },
    { title: '背包', body: '右下角背包可查看与使用道具（如保暖符等）。<br>遇到冻结或特殊状况时，可在这里使用道具。', target: '#bg-bag-fab', waitFor: 'target', hint: '👉 可点击背包试试（或点下一步跳过）' },
    { title: '完成引导', body: '引导结束！你已经看过主要按钮与功能。<br><br>以后想重看：点下方 <b>📖 引导</b> 按钮。<br>想看省流规则：点 <b>❓ 玩法</b>。', target: '#bg-save-btn', hint: '点击「完成」结束引导' }
  ];

  function _bgTutEl(id){ return document.getElementById(id); }
  function _bgTutShow(){
    var ov = _bgTutEl('bg-tutorial-overlay');
    if(ov){ ov.style.display = 'flex'; ov.style.pointerEvents = 'none'; }
  }
  function _bgTutHide(){
    var ov = _bgTutEl('bg-tutorial-overlay');
    if(ov){ ov.style.display = 'none'; ov.style.pointerEvents = 'none'; }
  }
  function _bgTutClearHighlight(){
    try{ document.querySelectorAll('.bg-tut-hl').forEach(function(el){ el.classList.remove('bg-tut-hl'); }); }catch(e){}
  }
  function _bgTutHighlight(target){
    _bgTutClearHighlight();
    if(!target) return null;
    try{ target.classList.add('bg-tut-hl'); }catch(e){}
    try{ target.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' }); }catch(e){}
    return target;
  }
  function _bgTutPlaceBox(target){
    var box = _bgTutEl('bg-tutorial-box');
    if(!box) return;
    box.style.position = 'fixed';
    box.style.margin = '0';
    box.style.maxWidth = 'min(520px, calc(100vw - 24px))';
    box.style.zIndex = '9998';
    box.style.pointerEvents = 'auto';
    if(!target){
      box.style.left = '50%'; box.style.top = '50%';
      box.style.transform = 'translate(-50%, -50%)';
      box.style.right = 'auto'; box.style.bottom = 'auto';
      return;
    }
    var r = target.getBoundingClientRect();
    var bw = Math.min(520, window.innerWidth - 24);
    var bh = box.offsetHeight || 220;
    var gap = 12;
    var left = r.left + (r.width / 2) - (bw / 2);
    left = Math.max(12, Math.min(left, window.innerWidth - bw - 12));
    var top = r.bottom + gap;
    if(top + bh > window.innerHeight - 12){
      top = r.top - bh - gap;
    }
    if(top < 12){
      // fallback: bottom center
      top = Math.max(12, window.innerHeight - bh - 12);
    }
    box.style.left = left + 'px';
    box.style.top = top + 'px';
    box.style.transform = 'none';
    box.style.right = 'auto'; box.style.bottom = 'auto';
  }

  async function startBGTutorial_(force){
    try{ if(!force && localStorage.getItem('boardGameTutorial_v31')) return; }catch(e){}
    var ov = _bgTutEl('bg-tutorial-overlay');
    var titleEl = _bgTutEl('bg-tutorial-title');
    var bodyEl = _bgTutEl('bg-tutorial-body');
    var hintEl = _bgTutEl('bg-tutorial-hint');
    var nextBtn = _bgTutEl('bg-tutorial-next');
    var skipBtn = _bgTutEl('bg-tutorial-skip');
    if(!ov || !titleEl || !bodyEl || !nextBtn){ 
      // fallback to old behavior
      for(var j=0;j<_tutorialSteps.length;j++){ await showV3Alert_(_tutorialSteps[j].title, _tutorialSteps[j].body); }
      try{ localStorage.setItem('boardGameTutorial_v31', '1'); }catch(e){}
      return;
    }
    _bgTutShow();
    var skipped = false;
    for(var i=0; i<_tutorialSteps.length; i++){
      if(skipped) break;
      var step = _tutorialSteps[i];
      var target = step.target ? document.querySelector(step.target) : null;
      _bgTutHighlight(target);
      titleEl.textContent = step.title || '';
      bodyEl.innerHTML = step.body || '';
      hintEl.textContent = step.hint || (step.waitFor === 'target' ? '点击高亮区域或按「下一步」继续' : '点击「下一步」继续');
      nextBtn.textContent = (i === _tutorialSteps.length - 1) ? '完成' : '下一步 →';
      _bgTutPlaceBox(target);
      // reposition after scroll/layout
      await new Promise(function(r){ setTimeout(r, 80); });
      _bgTutPlaceBox(target);

      await new Promise(function(resolve){
        var done = false;
        function cleanup(){
          if(done) return; done = true;
          nextBtn.removeEventListener('click', onNext);
          skipBtn && skipBtn.removeEventListener('click', onSkip);
          if(target && onTarget) target.removeEventListener('click', onTarget);
          resolve();
        }
        function onNext(e){ if(e){ e.preventDefault(); e.stopPropagation(); } cleanup(); }
        function onSkip(e){ if(e){ e.preventDefault(); e.stopPropagation(); } skipped = true; cleanup(); }
        function onTarget(){ /* let the original click run */ setTimeout(cleanup, 0); }
        nextBtn.addEventListener('click', onNext);
        if(skipBtn) skipBtn.addEventListener('click', onSkip);
        if(target && step.waitFor === 'target'){
          target.addEventListener('click', onTarget);
        }
      });
    }
    _bgTutClearHighlight();
    _bgTutHide();
    try{ localStorage.setItem('boardGameTutorial_v31', '1'); }catch(e){}
  }
  window.startBGTutorial_ = startBGTutorial_;

  async function runTutorial_(){
    return startBGTutorial_(false);
  }

  // ── 登入 UID ──
  var _origS1 = s1Confirm;
  s1Confirm = function(){
    var id = (document.getElementById('inp-id') || {}).value.trim();
    var uid = String((document.getElementById('inp-uid') || {}).value || '').trim();
    if(!id){ document.getElementById('id-err').textContent = '请输入论坛 ID'; return; }
    if(!uid || isNaN(parseInt(uid, 10))){ document.getElementById('id-err').textContent = '请输入有效 UID（数字）'; return; }
    G.forumUid = uid;
    saveLoginMap_(id, uid);
    _origS1();
  };
  window.s1Confirm = s1Confirm;

  function initForumDates_(){
    var fs = document.getElementById('fff-date-start');
    var fe = document.getElementById('fff-date-end');
    var rangeBox = document.getElementById('fff-date-range');
    var unlockRow = document.getElementById('fff-unlock-row');
    var unlockInput = document.getElementById('fff-unlock-code');
    var hint = document.getElementById('fff-date-hint');
    var rule = getFetchPeriodRule_();

    if(rule.locked){
      window._fffDateUnlocked = false;
      if(fs){ fs.value = rule.start; fs.disabled = true; }
      if(fe){ fe.value = rule.end; fe.disabled = true; }
      if(rangeBox) rangeBox.style.display = '';
      if(unlockRow) unlockRow.style.display = 'none';
      if(hint) hint.innerHTML = '当前为本机日期活动期间，仅抓取 <b>' + rule.start + '</b> ~ <b>' + rule.end + '</b> 的回复。';
      return;
    }

    if(fs) fs.disabled = false;
    if(fe) fe.disabled = false;
    var unlocked = !!window._fffDateUnlocked;
    if(rangeBox) rangeBox.style.display = unlocked ? '' : 'none';
    if(unlockRow) unlockRow.style.display = unlocked ? 'none' : 'flex';
    if(hint) hint.innerHTML = '目前非活动时间，不可使用论坛抓取。<br>活动区间：<b>2026/11/23~2026/12/23</b>、<b>2026/12/24~2027/01/24</b>';
    if(rangeBox) rangeBox.style.display = 'none';
    if(unlockRow) unlockRow.style.display = 'none';
  }

  window.fffUnlockDates_ = function(){
    var input = document.getElementById('fff-unlock-code');
    var code = input ? String(input.value || '').trim().toUpperCase() : '';
    if(code !== 'SSTM'){
      alert('请输入 SSTM 解锁日期选择');
      if(input) input.focus();
      return;
    }
    window._fffDateUnlocked = true;
    initForumDates_();
  };

  function fffRefreshRemainderBox_(){
    var r = parseInt((G.forumRemainder && G.forumRemainder.replies) || 0, 10) || 0;
    var c = parseInt((G.forumRemainder && G.forumRemainder.citations) || 0, 10) || 0;
    var info = document.getElementById('fff-remainder-info');
    if(info) info.innerHTML = '回复 <b style="color:#FFD93D">' + r + '</b> / 被引用 <b style="color:#FFD93D">' + c + '</b>';
    var rr = document.getElementById('fff-rem-r'); if(rr) rr.value = String(r);
    var rc = document.getElementById('fff-rem-c'); if(rc) rc.value = String(c);
    var box = document.getElementById('fff-remainder-box'); if(box) box.style.display = '';
  }
  window.fffRefreshRemainderBox_ = fffRefreshRemainderBox_;
  window.fffToggleRemainderPartial_ = function(){
    var box = document.getElementById('fff-remainder-partial');
    if(!box) return;
    box.style.display = (box.style.display === 'none' || !box.style.display) ? 'block' : 'none';
    fffRefreshRemainderBox_();
  };
  window.fffRedeemStoredRemainder_ = function(mode){
    var availR = parseInt((G.forumRemainder && G.forumRemainder.replies) || 0, 10) || 0;
    var availC = parseInt((G.forumRemainder && G.forumRemainder.citations) || 0, 10) || 0;
    if(availR <= 0 && availC <= 0){
      if(typeof window.showV3Alert_==='function') window.showV3Alert_('🎁 未兑换库存', '目前没有未兑换的回复/被引用。');
      else alert('目前没有未兑换的回复/被引用。');
      return;
    }
    var useR = availR, useC = availC;
    if(mode === 'partial'){
      useR = Math.min(availR, Math.max(0, parseInt((document.getElementById('fff-rem-r') || {}).value, 10) || 0));
      useC = Math.min(availC, Math.max(0, parseInt((document.getElementById('fff-rem-c') || {}).value, 10) || 0));
      if(useR <= 0 && useC <= 0){
        if(typeof window.showV3Alert_==='function') window.showV3Alert_('🎁 未兑换库存', '请输入要兑换的回复/被引用数量。');
        else alert('请输入要兑换的回复/被引用数量。');
        return;
      }
    }
    var _calc = calcForumDice_(useR, useC);
    G.forumRemainder.replies = Math.max(0, availR - useR) + _calc.remR;
    G.forumRemainder.citations = Math.max(0, availC - useC) + _calc.remC;
    applyDiceFromForum_(useR, useC);
    updateForumRemainderUI_();
    fffRefreshRemainderBox_();
    try{ if(typeof saveV3State_==='function') saveV3State_(); }catch(e){}
    try{ if(typeof syncBackpack==='function') syncBackpack(); }catch(e){}
    if(typeof window.showV3Alert_==='function') window.showV3Alert_('🎁 兑换完成', '已兑换：回复 <b>' + _calc.usedR + '</b> / 被引用 <b>' + _calc.usedC + '</b><br>剩余未兑换（不足兌換/未選）：回复 <b>' + (G.forumRemainder.replies||0) + '</b> / 被引用 <b>' + (G.forumRemainder.citations||0) + '</b>');
  };

  var _origFffOpen = fffOpenModal;
  fffOpenModal = function(isUpdate){
    initForumDates_();
    var uid = getLoginUid_();
    var el = document.getElementById('fff-uid');
    if(el){ el.value = uid; el.readOnly = true; el.style.opacity = '0.85'; }
    _origFffOpen(isUpdate);
    if(el){ el.value = uid; el.readOnly = true; }
    try{ fffRefreshRemainderBox_(); }catch(e){}
  };
  window.fffOpenModal = fffOpenModal;

  window.warnBgUidChange_ = function(){ setMsg('要更改 UID 请返回登入画面重新登入'); };
  fffGetCurrentUid = function(){ return getLoginUid_() || G.forumUid || ''; };
  window.fffGetCurrentUid = fffGetCurrentUid;

  fffDoFetch = async function(){
    var uid = parseInt(getLoginUid_(), 10);
    if(!uid || isNaN(uid)){ alert('登入 UID 无效，请重新登入'); return; }
    var rule = getFetchPeriodRule_();
    var startDate, endDate;
    if(rule.locked){
      startDate = rule.start;
      endDate = rule.end;
      var fs = document.getElementById('fff-date-start');
      var fe = document.getElementById('fff-date-end');
      if(fs) fs.value = startDate;
      if(fe) fe.value = endDate;
    }else{
      if(!window._fffDateUnlocked){
        alert('目前非活动时间，不可使用论坛抓取（活动区间：2026/11/23~2026/12/23、2026/12/24~2027/01/24）');
      return;
      }
      startDate = (document.getElementById('fff-date-start') || {}).value || '';
      endDate = (document.getElementById('fff-date-end') || {}).value || '';
      if(!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)){
        alert('请选择有效的开始与结束日期');
        return;
      }
      if(startDate > endDate){
        alert('开始日期不能晚于结束日期');
        return;
      }
    }
    fffCloseModal(); fffOpenLoading();
    try{
      fffSetStatus('正在获取用户资料...');
      var slug = await fffGetUsername(uid);
      fffSetStatus('正在统计回复与被引用...');
      var raw = await fffScrape(uid, slug, startDate, endDate);
      fffSetStatus('正在查询云端逐日记录…');
      var cloud = await fetchActivityAll_(uid);
      var deduped = mergeByDay_(raw.byDay || {}, cloud.rows, startDate, endDate);
      fffCloseLoading();
      var remR = parseInt((G.forumRemainder && G.forumRemainder.replies) || 0, 10) || 0;
      var remC = parseInt((G.forumRemainder && G.forumRemainder.citations) || 0, 10) || 0;
      var availR = (parseInt(deduped.netR,10)||0) + remR;
      var availC = (parseInt(deduped.netC,10)||0) + remC;
      var html = '可新增：<b style="color:#FFD93D">' + deduped.netR + '</b> 回复 / <b style="color:#FFD93D">' + deduped.netC + '</b> 被引用';
      html += '<br><small style="opacity:.65">区间总计 ' + raw.replies + ' / ' + raw.citations + '</small>';
      html += '<br>未兑换库存：<b style="color:#7CFC90">' + remR + '</b> 回复 / <b style="color:#7CFC90">' + remC + '</b> 被引用';
      html += '<br>本次可兑换合计：<b style="color:#FFD93D">' + availR + '</b> 回复 / <b style="color:#FFD93D">' + availC + '</b> 被引用';
      if(deduped.skippedDates.length){
        html += '<br><small style="color:#ffb347">以下日期云端已有记录（仅 +0）：' +
          deduped.skippedDates.slice(0, 8).map(function(d){ return d.slice(5); }).join('、') + '</small>';
      }
      _fffResult = {
        uid: uid, startDate: startDate, endDate: endDate,
        rawR: raw.replies, rawC: raw.citations,
        netR: deduped.netR, netC: deduped.netC,
        remR: remR, remC: remC,
        availR: availR, availC: availC,
        byDay: deduped.netByDay, skippedDates: deduped.skippedDates
      };
      window._fffPendingRedeem = true;
      fffOpenResult(html, '选择兑换方式');
      var pr = document.getElementById('fff-partial-r');
      var pc = document.getElementById('fff-partial-c');
      if(pr) pr.value = String(availR);
      if(pc) pc.value = String(availC);
      var box = document.getElementById('fff-redeem-partial');
      if(box) box.style.display = 'none';
    }catch(err){
      fffCloseLoading();
      fffOpenModal(_fffIsUpdate);
      alert('读取失败：' + err.message);
    }
  };
  window.fffDoFetch = fffDoFetch;

  function calcForumDice_(netR, netC){
    var res = { 4: 0, 6: 0, 8: 0, 10: 0, 12: 0 };
    var usedR = 0, usedC = 0;
    (CONFIG.exchanges || []).forEach(function(ex){
      var amt = ex.source === 'replies' ? netR : netC;
      if(amt <= 0 || ex.amount <= 0) return;
      var units = Math.floor(amt / ex.amount);
      var n = units * ex.dice_count;
      var consumed = units * ex.amount;
      if(ex.source === 'replies') usedR = Math.max(usedR, consumed);
      else usedC = Math.max(usedC, consumed);
      if(ex.sign === '+') res[ex.dice_type] = (res[ex.dice_type] || 0) + n;
    });
    return { res:res, usedR:usedR, usedC:usedC, remR:Math.max(0, (parseInt(netR,10)||0) - usedR), remC:Math.max(0, (parseInt(netC,10)||0) - usedC) };
  }

  function applyDiceFromForum_(netR, netC){
    var calc = calcForumDice_(netR, netC);
    var res = calc.res;
    if(_fffIsUpdate){
      [4, 6, 8, 10, 12].forEach(function(t){ G.dice[t] = (G.dice[t] || 0) + (res[t] || 0); });
      updateDiceUI(); saveBalance();
      setMsg('论坛兑换：使用 ' + calc.usedR + ' 回复 / ' + calc.usedC + ' 被引用，剩余未兑换 ' + calc.remR + ' 回复 / ' + calc.remC + ' 被引用');
    }else{
      document.getElementById('inp-replies').value = calc.usedR;
      document.getElementById('inp-citations').value = calc.usedC;
      calcDice();
    }
    return calc;
  }

  fffConfirm = function(){
    fffCloseResult();
    if(!_fffResult) return;
    var r = _fffResult;
    var availR = parseInt((r.availR != null ? r.availR : r.netR),10) || 0;
    var availC = parseInt((r.availC != null ? r.availC : r.netC),10) || 0;
    var useR = availR, useC = availC;
    if(window._fffPendingRedeem){
      var choice = window._fffRedeemChoice || 'all';
      if(choice === 'none'){
        useR = 0; useC = 0;
      } else if(choice === 'partial'){
        useR = Math.min(availR, Math.max(0, parseInt((document.getElementById('fff-partial-r') || {}).value, 10) || 0));
        useC = Math.min(availC, Math.max(0, parseInt((document.getElementById('fff-partial-c') || {}).value, 10) || 0));
      }
      // 未兑换库存 + 本次新增 合并成一个池；可兌換部分兌換成骰子，不足兌換的餘數保留為未兌換
      var _calc = calcForumDice_(useR, useC);
      G.forumRemainder.replies = Math.max(0, availR - useR) + _calc.remR;
      G.forumRemainder.citations = Math.max(0, availC - useC) + _calc.remC;
      updateForumRemainderUI_();
      window._fffPendingRedeem = false;
      window._fffRedeemChoice = null;
      window._fffLastRedeemCalc = _calc;
    }
      G.forumCreditedByDay = G.forumCreditedByDay || {};
      Object.keys(r.byDay || {}).forEach(function(d){
        var c = r.byDay[d];
        var rr = parseInt(c.replies,10)||0;
        var cc = parseInt(c.citations,10)||0;
        var prev = G.forumCreditedByDay[d] || {replies:0,citations:0};
        G.forumCreditedByDay[d] = { replies: Math.max(parseInt(prev.replies,10)||0, rr), citations: Math.max(parseInt(prev.citations,10)||0, cc) };
        logBoardActivityToGAS_(r.uid, d, rr, cc);
      });
    logForumFetchToGAS_({
      mode: _fffIsUpdate ? 'board_v3_update' : 'board_v3_start',
      forum_uid: String(r.uid),
      reply_count: useR, citation_count: useC,
      startDate: r.startDate, endDate: r.endDate
    });
    var _calc2 = window._fffLastRedeemCalc || calcForumDice_(useR, useC);
    window._fffLastRedeemCalc = null;
    // 套用骰子（只用可兌換的整數部分）
    if(_fffIsUpdate){
      [4,6,8,10,12].forEach(function(t){ G.dice[t] = (G.dice[t] || 0) + ((_calc2.res||{})[t] || 0); });
      updateDiceUI(); saveBalance();
      setMsg('论坛兑换：使用 ' + _calc2.usedR + ' 回复 / ' + _calc2.usedC + ' 被引用，剩余未兑换 ' + (G.forumRemainder.replies||0) + ' 回复 / ' + (G.forumRemainder.citations||0) + ' 被引用');
    }else{
      var _ir=document.getElementById('inp-replies'); if(_ir) _ir.value = _calc2.usedR;
      var _ic=document.getElementById('inp-citations'); if(_ic) _ic.value = _calc2.usedC;
      calcDice();
    }
    saveV3State_();
    updateForumRemainderUI_();
  };
  window.fffConfirm = fffConfirm;

  window.fffShowRedeemChoice_ = function(mode){
    window._fffRedeemChoice = mode;
    var box = document.getElementById('fff-redeem-partial');
    if(box) box.style.display = mode === 'partial' ? 'block' : 'none';
    if(mode === 'all') fffConfirm();
  };
  window.fffConfirmPartial_ = function(){ window._fffRedeemChoice = 'partial'; fffConfirm(); };

  // ── 冻结 ──
  function sanitizeRuntimeState_(reason){
    try{
      var changed = false;
      var maxLap = 5000;
      var maxFrozen = 30;
      var lap = parseInt(G.lap,10);
      if(isNaN(lap) || lap < 0){ G.lap = 0; changed = true; }
      else if(lap > maxLap){
        var backup = {at:Date.now(), reason:String(reason||'sanitize'), before:{lap:G.lap,pos:G.pos,frozen:G.frozen,forumTask:G.forumTask,rollCount:G.rollCount,moveCount:G.moveCount,coins:(window.MG?MG.coins:null),bank:(window.MG?MG.bank:null)}};
        try{ localStorage.setItem('bgame_last_anomaly_'+(G.userId||'guest'), JSON.stringify(backup)); }catch(e){}
        G.__anomaly = backup;
        G.lap = maxLap;
        changed = true;
        try{ console.warn('[board_game] anomaly lap clamped', backup); }catch(e){}
      }
      if(G.frozen != null){
        var fr = parseInt(G.frozen,10); if(isNaN(fr) || fr < 0){ G.frozen = 0; changed = true; }
        else if(fr > 99){ G.frozen = 99; changed = true; }
        else if(fr !== G.frozen){ G.frozen = fr; changed = true; }
      }
      if((parseInt(G.frozen,10)||0) >= 99 && !G.forumTask){
        G.__anomaly = G.__anomaly || {at:Date.now(), reason:String(reason||'sanitize')};
        G.__anomaly.frozenBefore = G.frozen;
        G.frozen = 0; G.frozenAt = 0; G.frozenForumBaseline = null;
        changed = true;
        try{ localStorage.setItem('bgame_last_anomaly_'+(G.userId||'guest'), JSON.stringify(G.__anomaly)); }catch(e){}
        try{ console.warn('[board_game] abnormal frozen(>=99 without task) cleared'); }catch(e){}
      }
      var _fzMax = 1 + Math.floor(Math.max(0, parseInt(G.lap,10)||0) / 5);
      var _fzNow = parseInt(G.frozen,10)||0;
      if(_fzNow > 0 && _fzNow < 99 && _fzNow > _fzMax){
        G.__anomaly = G.__anomaly || {at:Date.now(), reason:String(reason||'sanitize')};
        G.__anomaly.frozenBefore = G.__anomaly.frozenBefore != null ? G.__anomaly.frozenBefore : G.frozen;
        G.frozen = _fzMax;
        changed = true;
        try{ localStorage.setItem('bgame_last_anomaly_'+(G.userId||'guest'), JSON.stringify(G.__anomaly)); }catch(e){}
      }
      if(G.pos != null){
        var p = parseInt(G.pos,10); var maxPos = (typeof BOARD!=='undefined' && BOARD.length)?BOARD.length-1:27;
        if(isNaN(p)||p<0) { G.pos=0; changed=true; }
        else if(p>maxPos){ G.pos = ((p% (maxPos+1)) + (maxPos+1)) % (maxPos+1); changed=true; }
      }
      return changed;
    }catch(e){ return false; }
  }
  window.sanitizeRuntimeState_ = sanitizeRuntimeState_;
  window.getBoardAnomalyBackup_ = function(){ try{ return JSON.parse(localStorage.getItem('bgame_last_anomaly_'+(G.userId||'guest'))||'null'); }catch(e){ return null; } };
  window.clearBoardAnomalyBackup_ = function(){ try{ localStorage.removeItem('bgame_last_anomaly_'+(G.userId||'guest')); }catch(e){} };

  function ensureFrozenMeta_(){
    sanitizeRuntimeState_('ensureFrozenMeta_');
    var justFrozen = false;
    if(G.frozen > 0 && !G.frozenAt){ G.frozenAt = Date.now(); justFrozen = true; }
    if(G.frozen > 0 && (!G.frozenForumBaseline || typeof G.frozenForumBaseline !== 'object')){
      G.frozenForumBaseline = { baselineR:null, baselineC:null, creditedR:0, creditedC:0, fromDate:'', lastFetchAt:0, baselineReady:false };
      justFrozen = true;
    }
    // 舊版相容：v3.14 只有 creditedR/creditedC，沒有 baselineR/baselineC/baselineReady
    if(G.frozen > 0 && G.frozenForumBaseline && typeof G.frozenForumBaseline === 'object'){
      var b = G.frozenForumBaseline;
      var hasNew = ('baselineReady' in b) || ('baselineR' in b) || ('baselineC' in b);
      var hasOld = ('creditedR' in b) || ('creditedC' in b);
      if(!hasNew && hasOld){
        b.baselineR = 0; b.baselineC = 0; b.baselineReady = true; // 舊版以 credited 當已計入量，基準視為 0
      }
    }
    if(G.frozen === 0){ G.frozenAt = 0; G.frozenForumBaseline = null; }
    // 凍結開始時自動抓一次基準，避免把凍結前已產生的回覆/被引用算成解凍進度
    if(justFrozen && G.frozen > 0 && G.frozenForumBaseline && !G.frozenForumBaseline.baselineReady && !G.frozenForumBaseline._capturing){
      G.frozenForumBaseline._capturing = true;
      captureFreezeForumBaseline_(true).finally(function(){ try{ if(G.frozenForumBaseline) G.frozenForumBaseline._capturing=false; }catch(e){} });
    }
  }
  async function captureFreezeForumBaseline_(silent){
    try{
      ensureFrozenMeta_();
      if(!(G.frozen > 0)) return {ok:false, reason:'not_frozen'};
      var uid = String(G.forumUid || (function(){ try{return localStorage.getItem('boardGameLoginUid_v1')||'';}catch(e){return '';} })() || '').trim();
      if(!/^\d+$/.test(uid)) return {ok:false, reason:'no_uid'};
      var startDate = (function(){ var d=new Date(G.frozenAt || Date.now()); var p=n=>String(n).padStart(2,'0'); return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate()); })();
      var endDate = (function(){ var d=new Date(); var p=n=>String(n).padStart(2,'0'); return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate()); })();
      var slug = await fffGetUsername(uid);
      var raw = await fffScrape(uid, slug, startDate, endDate);
      G.frozenForumBaseline = G.frozenForumBaseline || { baselineR:null, baselineC:null, creditedR:0, creditedC:0, fromDate:startDate, lastFetchAt:0, baselineReady:false };
      // 只在尚未建立基準時記錄，避免覆蓋
      if(G.frozenForumBaseline.baselineR == null) G.frozenForumBaseline.baselineR = parseInt(raw.replies,10)||0;
      if(G.frozenForumBaseline.baselineC == null) G.frozenForumBaseline.baselineC = parseInt(raw.citations,10)||0;
      G.frozenForumBaseline.fromDate = startDate;
      G.frozenForumBaseline.baselineReady = true;
      G.frozenForumBaseline.baselineAt = Date.now();
      try{ if(typeof saveV3State_==='function') saveV3State_(); }catch(e){}
      return {ok:true, baselineR:G.frozenForumBaseline.baselineR, baselineC:G.frozenForumBaseline.baselineC};
    }catch(e){
      return {ok:false, reason:String((e&&e.message)||e)};
    }
  }
  function afterUnfreeze_(msg){
    closeOv(); updateBar(); G.pending = false; updateDiceUI();
    if(G.frozen === 0){ G.frozenAt = 0; G.frozenForumBaseline = null; }
    try{ if(typeof saveV3State_==='function') saveV3State_(); }catch(e){}
    try{ if(typeof saveBoardV3ToGAS_==='function') saveBoardV3ToGAS_(); }catch(e){}
    setMsg(msg);
    if(G.frozen === 0){
      setSp('char-sprite', 'idle'); setSp('p-avatar', 'idle'); setSp('center-char', 'idle');
      if(G.autoRoll) setTimeout(function(){ doRollV3_(); }, 400);
    }
  }
  async function fetchForumForUnfreeze_(){
    try{
      ensureFrozenMeta_();
      var uid = String(G.forumUid || (function(){ try{return localStorage.getItem('boardGameLoginUid_v1')||'';}catch(e){return '';} })() || '').trim();
      if(!/^\d+$/.test(uid)){
        if(typeof window.showV3Alert_==='function') await window.showV3Alert_('❄️ 解冻抓取', '请先用论坛 UID 登入，才能抓取论坛回复/被引用记录。');
        return;
      }
      var startDate = (function(){
        var d = new Date(G.frozenAt || Date.now());
        var p=n=>String(n).padStart(2,'0');
        return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate());
      })();
      var endDate = (function(){ var d=new Date(); var p=n=>String(n).padStart(2,'0'); return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate()); })();
      try{ if(typeof fffOpenLoading==='function') fffOpenLoading(); }catch(e){}
      try{ if(typeof fffSetStatus==='function') fffSetStatus('正在抓取论坛记录（冻结解冻用）… 统计起点：'+startDate); }catch(e){}
      var slug = await fffGetUsername(uid);
      var raw = await fffScrape(uid, slug, startDate, endDate, (G.frozenAt||0));
      try{ if(typeof fffCloseLoading==='function') fffCloseLoading(); }catch(e){}
      var totalR = parseInt(raw.replies,10)||0;
      var totalC = parseInt(raw.citations,10)||0;
      G.frozenForumBaseline = G.frozenForumBaseline || { baselineR:null, baselineC:null, creditedR:0, creditedC:0, fromDate:startDate, lastFetchAt:0, baselineReady:false };

      // 若尚未有凍結基準：讓使用者選擇（避免把凍結前回覆誤算，也避免漏算凍結後已回覆）
      if(!G.frozenForumBaseline.baselineReady || G.frozenForumBaseline.baselineR == null || G.frozenForumBaseline.baselineC == null){
        try{ if(typeof window.closeV3Alert_==='function') window.closeV3Alert_(); }catch(e){}
        var choiceHtml = '目前抓到（'+startDate+' ~ '+endDate+'）：回复 <b>'+totalR+'</b> / 被引用 <b>'+totalC+'</b><br><br>'
          + '还没有冻结基准。请选择：<br>'
          + '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">'
          + '<button id="bg-frz-base-as-base" style="padding:8px 10px;border-radius:8px;border:0;cursor:pointer;background:#6c757d;color:#fff">把这些当成冻结前基准（不计入）</button>'
          + '<button id="bg-frz-base-as-new" style="padding:8px 10px;border-radius:8px;border:0;cursor:pointer;background:#2e7d32;color:#fff">把这些算作冻结后新增（计入解冻）</button>'
          + '</div>'
          + '<div style="opacity:.75;font-size:12px;margin-top:8px">若你是先回复再冻结，请选「当成冻结前基准」。若你是冻结后才回复的，请选「算作冻结后新增」。</div>';
        if(typeof window.showV3Alert_==='function') window.showV3Alert_('📡 设置冻结基准', choiceHtml);
        setTimeout(function(){
          var asBase=document.getElementById('bg-frz-base-as-base');
          var asNew=document.getElementById('bg-frz-base-as-new');
          if(asBase) asBase.onclick=function(){
            G.frozenForumBaseline.baselineR = totalR;
            G.frozenForumBaseline.baselineC = totalC;
            G.frozenForumBaseline.creditedR = 0;
            G.frozenForumBaseline.creditedC = 0;
            G.frozenForumBaseline.fromDate = startDate;
            G.frozenForumBaseline.lastFetchAt = Date.now();
            G.frozenForumBaseline.baselineReady = true;
            try{ if(typeof saveV3State_==='function') saveV3State_(); }catch(e){}
            try{ if(typeof window.closeV3Alert_==='function') window.closeV3Alert_(); }catch(e){}
            if(typeof window.showV3Alert_==='function') window.showV3Alert_('📡 已记录冻结基准', '已记录冻结基准（回复 '+totalR+' / 被引用 '+totalC+'）。之后新增的回复/被引用再按一次抓取才会计入解冻。');
            try{ showFreezeOv(); }catch(e){}
          };
          if(asNew) asNew.onclick=function(){
            G.frozenForumBaseline.baselineR = 0;
            G.frozenForumBaseline.baselineC = 0;
            G.frozenForumBaseline.creditedR = 0;
            G.frozenForumBaseline.creditedC = 0;
            G.frozenForumBaseline.fromDate = startDate;
            G.frozenForumBaseline.lastFetchAt = Date.now();
            G.frozenForumBaseline.baselineReady = true;
            try{ if(typeof saveV3State_==='function') saveV3State_(); }catch(e){}
            try{ if(typeof window.closeV3Alert_==='function') window.closeV3Alert_(); }catch(e){}
            var addR2 = Math.max(0, totalR);
            var addC2 = Math.max(0, totalC);
            var msg2 = '已將本次抓到的數量視為凍結後新增：回覆 <b>'+addR2+'</b> / 被引用 <b>'+addC2+'</b><br><span style="opacity:.75;font-size:12px">僅用於確認解凍，不會加入未兌換庫存。</span>';
            var extra2='';
            if(addR2>=5) extra2 += '<div style="margin-top:8px"><button id="bg-frz-unfreeze-r" style="padding:8px 10px;border-radius:8px;border:0;cursor:pointer;background:#2e7d32;color:#fff">確認解凍（消耗 5 回覆）</button></div>';
            if(addC2>=1) extra2 += '<div style="margin-top:8px"><button id="bg-frz-unfreeze-c" style="padding:8px 10px;border-radius:8px;border:0;cursor:pointer;background:#2e7d32;color:#fff">確認解凍（消耗 1 被引用）</button></div>';
            extra2 += '<br><div style="margin-top:8px;opacity:.85;font-size:12px">如果系統抓不到但你確定有回覆/被引用，可手動解除一次凍結（不會贈送回覆/被引用數）。</div>'
              + '<div style="margin-top:8px"><button id="bg-frz-force-count" style="padding:8px 10px;border-radius:8px;border:0;cursor:pointer;background:#ef6c00;color:#fff">已经有回复但系统抓取不到(解除解冻一次)</button></div>';
            if(typeof window.showV3Alert_==='function') window.showV3Alert_('📡 已確認凍結後資料', msg2 + extra2);
            setTimeout(function(){
              var br=document.getElementById('bg-frz-unfreeze-r');
              if(br) br.onclick=function(){ if(addR2<5) return; G.frozen=Math.max(0,(parseInt(G.frozen,10)||0)-1); G.frozenForumBaseline.creditedR=(parseInt(G.frozenForumBaseline.creditedR,10)||0)+5; try{ if(typeof saveV3State_==='function') saveV3State_(); }catch(e){} try{ if(typeof window.closeV3Alert_==='function') window.closeV3Alert_(); }catch(e){} try{ afterUnfreeze_('已確認回覆達標，解凍一次（未加入未兌換庫存），剩餘凍結 '+G.frozen+' 回'); }catch(e){ try{ showFreezeOv(); }catch(e2){} } };
              var bc=document.getElementById('bg-frz-unfreeze-c');
              if(bc) bc.onclick=function(){ if(addC2<1) return; G.frozen=Math.max(0,(parseInt(G.frozen,10)||0)-1); G.frozenForumBaseline.creditedC=(parseInt(G.frozenForumBaseline.creditedC,10)||0)+1; try{ if(typeof saveV3State_==='function') saveV3State_(); }catch(e){} try{ if(typeof window.closeV3Alert_==='function') window.closeV3Alert_(); }catch(e){} try{ afterUnfreeze_('已確認被引用達標，解凍一次（未加入未兌換庫存），剩餘凍結 '+G.frozen+' 回'); }catch(e){ try{ showFreezeOv(); }catch(e2){} } };
              var btn=document.getElementById('bg-frz-force-count');
              if(btn) btn.onclick=function(){ G.frozen=Math.max(0,(parseInt(G.frozen,10)||0)-1); try{ if(typeof saveV3State_==='function') saveV3State_(); }catch(e){} try{ if(typeof window.closeV3Alert_==='function') window.closeV3Alert_(); }catch(e){} try{ afterUnfreeze_('已手動解除凍結一次（未贈送回覆/被引用數），剩餘凍結 '+G.frozen+' 回'); }catch(e){ try{ showFreezeOv(); }catch(e2){} } };
            },50);
          };
        }, 50);
        return;
      }

      var baseR = parseInt(G.frozenForumBaseline.baselineR,10)||0;
      var baseC = parseInt(G.frozenForumBaseline.baselineC,10)||0;
      var availR = Math.max(0, totalR - baseR);
      var availC = Math.max(0, totalC - baseC);
      G.frozenForumBaseline.fromDate = startDate;
      G.frozenForumBaseline.lastFetchAt = Date.now();
      try{ if(typeof saveV3State_==='function') saveV3State_(); }catch(e){}
      try{ if(typeof window.closeV3Alert_==='function') window.closeV3Alert_(); }catch(e){}
      var msg = '抓取完成（'+startDate+' ~ '+endDate+'）<br>冻结后新增：回复 <b>'+availR+'</b> / 被引用 <b>'+availC+'</b><br><span style="opacity:.75;font-size:12px">仅用于確認解凍，不會加入未兌換庫存。</span>';
      var extra = '';
      if(availR >= 5){
        extra += '<div style="margin-top:8px"><button id="bg-frz-unfreeze-r" style="padding:8px 10px;border-radius:8px;border:0;cursor:pointer;background:#2e7d32;color:#fff">確認解凍（消耗 5 回覆）</button></div>';
      }
      if(availC >= 1){
        extra += '<div style="margin-top:8px"><button id="bg-frz-unfreeze-c" style="padding:8px 10px;border-radius:8px;border:0;cursor:pointer;background:#2e7d32;color:#fff">確認解凍（消耗 1 被引用）</button></div>';
      }
      if(!(availR >= 5 || availC >= 1)){
        extra += '<br><span style="opacity:.75;font-size:12px">目前數量不足解凍（需 5 回覆或 1 被引用）。</span>';
      }
      extra += '<br><div style="margin-top:8px;opacity:.85;font-size:12px">如果你確定已經有回覆/被引用，但系統抓取不到，可使用下方按鈕手動解除一次凍結（不會贈送回覆數/被引用數）。</div>'
        + '<div style="margin-top:8px"><button id="bg-frz-force-count" style="padding:8px 10px;border-radius:8px;border:0;cursor:pointer;background:#ef6c00;color:#fff">已经有回复但系统抓取不到(解除解冻一次)</button></div>';
      if(typeof window.showV3Alert_==='function') window.showV3Alert_('📡 抓取完成', msg + extra);
      setTimeout(function(){
        var br=document.getElementById('bg-frz-unfreeze-r');
        if(br) br.onclick=function(){
          if(availR < 5) return;
          G.frozen = Math.max(0, (parseInt(G.frozen,10)||0) - 1);
          G.frozenForumBaseline = G.frozenForumBaseline || {};
          G.frozenForumBaseline.creditedR = (parseInt(G.frozenForumBaseline.creditedR,10)||0) + 5;
          G.frozenForumBaseline.lastFetchAt = Date.now();
          try{ if(typeof saveV3State_==='function') saveV3State_(); }catch(e){}
          try{ if(typeof window.closeV3Alert_==='function') window.closeV3Alert_(); }catch(e){}
          try{ afterUnfreeze_('已確認回覆達標，解凍一次（未加入未兌換庫存），剩餘凍結 ' + G.frozen + ' 回'); }catch(e){ try{ showFreezeOv(); }catch(e2){} }
        };
        var bc=document.getElementById('bg-frz-unfreeze-c');
        if(bc) bc.onclick=function(){
          if(availC < 1) return;
          G.frozen = Math.max(0, (parseInt(G.frozen,10)||0) - 1);
          G.frozenForumBaseline = G.frozenForumBaseline || {};
          G.frozenForumBaseline.creditedC = (parseInt(G.frozenForumBaseline.creditedC,10)||0) + 1;
          G.frozenForumBaseline.lastFetchAt = Date.now();
          try{ if(typeof saveV3State_==='function') saveV3State_(); }catch(e){}
          try{ if(typeof window.closeV3Alert_==='function') window.closeV3Alert_(); }catch(e){}
          try{ afterUnfreeze_('已確認被引用達標，解凍一次（未加入未兌換庫存），剩餘凍結 ' + G.frozen + ' 回'); }catch(e){ try{ showFreezeOv(); }catch(e2){} }
        };
        var btn=document.getElementById('bg-frz-force-count');
        if(btn) btn.onclick=function(){
          // 不贈送回覆/被引用數；僅手動解除一次凍結
          G.frozen = Math.max(0, (parseInt(G.frozen,10)||0) - 1);
          try{ if(typeof saveV3State_==='function') saveV3State_(); }catch(e){}
          try{ if(typeof window.closeV3Alert_==='function') window.closeV3Alert_(); }catch(e){}
          try{ afterUnfreeze_('已手動解除凍結一次（未贈送回覆/被引用數），剩餘凍結 ' + G.frozen + ' 回'); }catch(e){ try{ showFreezeOv(); }catch(e2){} }
        };
      },50);
      try{ showFreezeOv(); }catch(e){}
    }catch(err){
      try{ if(typeof fffCloseLoading==='function') fffCloseLoading(); }catch(e){}
      try{ if(typeof window.closeV3Alert_==='function') window.closeV3Alert_(); }catch(e){}
      if(typeof window.showV3Alert_==='function') await window.showV3Alert_('📡 抓取失败', '读取论坛记录失败：' + ((err&&err.message)||err));
    }
  }
  showFreezeOv = function(){
    ensureFrozenMeta_();
    if(G.autoRoll && G.effectSkip && G.frozen < 99 && tryAutoUnfreeze_()){
      G.pending = false; updateDiceUI(); updateBar();
      if(G.autoRoll) setTimeout(function(){ doRollV3_(); }, 400);
      return;
    }
    var isTask = G.frozen >= 99;
    document.getElementById('ov-card').className = 'ov-card freeze';
    document.getElementById('ov-icon').textContent = '❄️';
    document.getElementById('ov-type').textContent = '冻结中';
    document.getElementById('ov-dice').textContent = '';
    document.getElementById('ov-name').textContent = isTask ? '任务待完成' : ('冻结 ' + G.frozen + ' 回合');
    var descEl = document.getElementById('ov-desc');
    descEl.textContent = '';
    var btnsEl = document.getElementById('ov-btns');
    btnsEl.innerHTML = '';
    if(isTask){
      var wait = Math.max(0, (typeof _taskUnlockAt === 'number' ? _taskUnlockAt : 0) - Date.now());
      var ft = G.forumTask || {};
      var need = Math.max(1, parseInt(ft.need,10) || (ft.type==='task_citation'?1:3));
      var taskLabel = ft.desc || (ft.type==='task_citation' ? ('需被他人引用 '+need+' 次后方可继续游戏') : ('需在新手保护区完成 '+need+' 次有效回复后方可继续游戏'));
      descEl.textContent = taskLabel + '（按下「任务已完成」会自动检查论坛记录，确认完成后才会解除；不会占用兑换骰子次数）';
      var bDone = document.createElement('button');
      bDone.className = 'ov-btn gold';
      bDone.textContent = wait > 0 ? ('✅ 任务已完成，检查论坛（' + Math.ceil(wait / 1000) + 's）') : '✅ 任务已完成，检查论坛';
      if(wait > 0){
        bDone.disabled = true;
        setTimeout(function(){ bDone.disabled = false; bDone.textContent = '✅ 任务已完成，检查论坛'; }, wait);
      }
      bDone.onclick = function(){
        if(Date.now() < _taskUnlockAt){ setMsg('请稍候，再按下进行论坛检查'); return; }
        if(typeof window.checkForumTask_ === 'function') { window.checkForumTask_(); return; }
        // 兜底：若检查函数不存在，不允许直接解冻
        if(typeof window.showV3Alert_==='function') window.showV3Alert_('❌ 无法检查任务', '缺少论坛检查函数，无法确认任务完成，暂不解除冻结。');
        else alert('缺少论坛检查函数，无法确认任务完成，暂不解除冻结。');
      };
      btnsEl.appendChild(bDone);
      // 不提供跳过任务按钮：必须完成论坛任务才可解除
    } else {
      descEl.textContent = '请消耗保暖符、5 回复、1 被引用或 ' + CONFIG.unfreeze_per_turn + ' 颗骰子提前解冻。';
      var wrap = document.createElement('div');
      wrap.className = 'freeze-opts'; wrap.style.marginTop = '8px';
      var warmthN = countBackpack_('warmth');
      var wb = document.createElement('button');
      wb.className = 'fbtn';
      wb.textContent = '使用保暖符（剩余 ' + warmthN + '）';
      wb.disabled = warmthN <= 0;
      wb.onclick = function(){
        var idx = G.backpack.findIndex(function(i){ return i.type === 'warmth'; });
        if(idx >= 0){ G.backpack.splice(idx, 1); G.frozen = Math.max(0, G.frozen - 1); }
        updateBackpackBtn(); syncBackpack(); renderWarmthBar_();
        afterUnfreeze_('使用保暖符解冻，剩余冻结 ' + G.frozen + ' 回');
      };
      wrap.appendChild(wb);
      var remR = G.forumRemainder.replies || 0, remC = G.forumRemainder.citations || 0;
      var rb = document.createElement('button');
      rb.className = 'fbtn'; rb.textContent = '消耗 5 回复解冻';
      rb.disabled = remR < 5;
      rb.onclick = function(){
        G.forumRemainder.replies = remR - 5; G.frozen = Math.max(0, G.frozen - 1);
        updateForumRemainderUI_();
        afterUnfreeze_('消耗 5 回复解冻，剩余冻结 ' + G.frozen + ' 回');
      };
      wrap.appendChild(rb);
      var cb = document.createElement('button');
      cb.className = 'fbtn'; cb.textContent = '消耗 1 被引用解冻';
      cb.disabled = remC < 1;
      cb.onclick = function(){
        G.forumRemainder.citations = remC - 1; G.frozen = Math.max(0, G.frozen - 1);
        updateForumRemainderUI_();
        afterUnfreeze_('消耗 1 被引用解冻，剩余冻结 ' + G.frozen + ' 回');
      };
      wrap.appendChild(cb);
      var diceType = [4, 6, 8, 10, 12].find(function(t){ return (G.dice[t] || 0) >= CONFIG.unfreeze_per_turn; });
      var db = document.createElement('button');
      db.className = 'fbtn';
      db.textContent = diceType ? ('消耗 ' + CONFIG.unfreeze_per_turn + ' 颗骰子（d' + diceType + '）解冻') : ('消耗 ' + CONFIG.unfreeze_per_turn + ' 颗骰子解冻');
      db.disabled = !diceType;
      db.onclick = function(){
        if(!diceType) return;
        G.dice[diceType] -= CONFIG.unfreeze_per_turn;
        G.frozen = Math.max(0, G.frozen - 1);
        afterUnfreeze_('消耗 d' + diceType + ' ×' + CONFIG.unfreeze_per_turn + ' 解冻，剩余冻结 ' + G.frozen + ' 回');
      };
      wrap.appendChild(db);
      var fbFetch = document.createElement('button');
      fbFetch.className = 'fbtn'; fbFetch.textContent = '📡 抓取论坛记录（解冻用）';
      fbFetch.onclick = function(){ fetchForumForUnfreeze_(); };
      wrap.appendChild(fbFetch);

      var fbBag = document.createElement('button');
      fbBag.className = 'fbtn'; fbBag.textContent = '🎒 打开背包（使用道具）';
      fbBag.onclick = function(){ try{ closeOv(); }catch(e){} try{ if(typeof toggleBag==='function') toggleBag(); else if(typeof toggleBackpack==='function') toggleBackpack(); else if(window.BP && typeof window.BP.open==='function') window.BP.open(); }catch(e){} };
      wrap.appendChild(fbBag);

      var fbShop = document.createElement('button');
      fbShop.className = 'fbtn'; fbShop.textContent = '🏪 打开商店（购买骰子/道具）';
      fbShop.onclick = function(){ try{ closeOv(); }catch(e){} try{ if(window.MG && typeof MG.openPanel==='function') MG.openPanel('shop'); }catch(e){} };
      wrap.appendChild(fbShop);

      var fbUpdate = document.createElement('button');
      fbUpdate.className = 'fbtn'; fbUpdate.textContent = '📡 论坛更新/兑换骰子';
      fbUpdate.onclick = function(){ try{ closeOv(); }catch(e){} try{ if(typeof fffOpenModal==='function') fffOpenModal(true); }catch(e){} };
      wrap.appendChild(fbUpdate);

      var fbClose = document.createElement('button');
      fbClose.className = 'fbtn'; fbClose.textContent = '↩ 先关闭（稍后再解冻）';
      fbClose.onclick = function(){ try{ closeOv(); }catch(e){} G.pending=false; try{ updateDiceUI(); }catch(e){} setMsg('仍处于冻结状态，可先去商店/背包/更新获取解冻资源'); };
      wrap.appendChild(fbClose);
      // 无可用资源时不额外显示跳过冻结按钮（依需求移除）
      descEl.appendChild(wrap);
    }
    document.getElementById('overlay').style.display = 'flex';
  };
  window.showFreezeOv = showFreezeOv;
  window.ensureFrozenMeta_ = ensureFrozenMeta_;

  // ── 圈数：doRoll 路径 ──
  var _origDoRoll = doRoll;
  doRoll = function(){
    if(G.pending) return;
    var mult = Math.max(1, parseInt(G.diceMult, 10) || 1);
    if(G.frozen > 0){ showFreezeOv(); return; }
    // 没有骰子时只提示，不要把自动投掷关掉。
    if(![4, 6, 8, 10, 12].some(function(t){ return G.dice[t] > 0; })){
      setMsg('骰子已全部用完！');
      return;
    }
    if(G.dice[G.sel] <= 0){
      G.sel = [4, 6, 8, 10, 12].find(function(t){ return G.dice[t] > 0; }) || G.sel;
      updateDiceUI();
    }
    var inp = document.getElementById('roll-count');
    var rollN = Math.max(1, parseInt(inp ? inp.value : 1, 10) || 1);
    var need = rollN * mult;
    if(G.dice[G.sel] < need){
      setMsg('骰子不足（×' + mult + ' 倍 × ' + rollN + ' 次需要 ' + need + ' 颗 d' + G.sel + '）');
      G.autoRoll = false;
      return;
    }
    // 原 doRoll 会消耗 rollN 颗；这里补扣倍数额外需要的骰子。
    G._v3EffectMult = mult;
    G._v3RollMult = mult;
    for(var m = rollN; m < need; m++){ G.dice[G.sel]--; }
    var fromPos = G.pos;
    G._v3LapFrom = fromPos;
    _origDoRoll();
  };
  window.doRoll = doRoll;

  var _origApplyCell = applyCell;
  applyCell = function(cell, dice, raw, result){
    var drops = [];
    if(cell.type === '奖励' && Math.random() < 0.08){ addWarmthCharm_(); drops.push('🧣 奖励掉落：保暖符 ×1'); }
    var diceDrop = rollRewardDiceDrop_();
    if(diceDrop) drops.push(diceDrop);
        var em = G._v3EffectMult || 1;
    var c = cell;
    // 冻结不随倍数放大：依格子/圈数规则决定回合数（至少1）
    if(cell.type === '冻结'){
      var maxF = 1 + Math.floor(Math.max(0, parseInt(G.lap,10)||0) / 5);
      var baseF = Math.max(1, parseInt(cell.freeze,10) || 1);
      var capped = Math.min(baseF, Math.max(1, maxF));
      c = Object.assign({}, cell, { freeze: capped });
    }
    _origApplyCell(c, dice, raw, result);
    if(drops.length){
      var dropTxt = drops.join('、');
      try{
        var desc = document.getElementById('ov-desc');
        if(desc && document.getElementById('overlay').style.display === 'flex'){
          desc.textContent = (desc.textContent ? desc.textContent + '\n\n' : '') + dropTxt;
        }
        var cm = document.getElementById('center-msg');
        if(cm) cm.textContent = (cm.textContent ? cm.textContent + ' ｜ ' : '') + dropTxt;
      }catch(e){}
    }
    // 倍数要保留到奖励/惩罚弹窗点确认时；结束时再由 endTurn 清理。
  };
  window.applyCell = applyCell;

  var _origMoveSteps = moveSteps;
  moveSteps = function(steps){
    if(!steps){ endTurn(); return; }
    var em = G._v3EffectMult || 1;
    _origMoveSteps(steps * em);
  };
  window.moveSteps = moveSteps;

  function countForwardLaps_(from, path){
    if(!path || !path.length) return 0;
    var laps = 0, prev = from;
    // 根据第一步判断方向，只有向前穿过起点才计圈；后退/罚退不计圈。
    var d0 = (path[0] - from + BOARD.length) % BOARD.length;
    var dir = d0 === BOARD.length - 1 ? -1 : 1;
    for(var i = 0; i < path.length; i++){
      var p = path[i];
      if(dir === 1 && p < prev) laps++;
      prev = p;
    }
    return laps;
  }
  var _origAnimWalk = animWalk;
  animWalk = function(path, onDone){
    var from = G._v3LapFrom != null ? G._v3LapFrom : G.pos;
    _origAnimWalk(path, function(){
      var laps = countForwardLaps_(from, path || []);
      for(var i = 0; i < laps; i++) onLapComplete_();
      G._v3LapFrom = null;
      if(onDone) onDone();
    });
  };
  window.animWalk = animWalk;

  function isOverlayOpen_(){
    var ov = document.getElementById('overlay');
    return ov && ov.style.display === 'flex';
  }
  function doRollV3_(){
    if(G.autoRoll && isOverlayOpen_()) return;
    if(!G.pending && !isOverlayOpen_()) doRoll();
  }
  window.toggleAutoRoll_ = function(){
    G.autoRoll = !G.autoRoll;
    var btn = document.getElementById('btn-auto-roll');
    if(btn) btn.textContent = G.autoRoll ? '⏹ 停止自动' : '▶ 自动投掷';
    if(G.autoRoll && !G.pending && !isOverlayOpen_()) doRollV3_();
  };
  window.onEffectSkipChange_ = function(){
    var cb = document.getElementById('chk-effect-skip');
    G.effectSkip = !!(cb && cb.checked);
  };
  window.onAutoItemsChange_ = function(){
    var cb = document.getElementById('chk-auto-items');
    G.autoUseItems = !!(cb && cb.checked);
  };

  var _origShowChanceCard = showChanceCard;
  showChanceCard = function(card, diceStr){
    G._ovAllowAutoSkip = !!(card && card.type !== 'task_reply' && card.type !== 'task_citation');
    _origShowChanceCard(card, diceStr);
  };
  var _origShowFateCard = showFateCard;
  showFateCard = function(card, diceStr){
    var isTask = card && (card.type === 'task_reply' || card.type === 'task_citation');
    G._ovAllowAutoSkip = !isTask;
    _origShowFateCard(card, diceStr);
  };

  jumpTo = function(dest, sourceLabel){
    var from = G.pos;
    charMove(dest, false);
    setTimeout(function(){
      G.pos = dest;
      hlCell(dest);
      updateBar();
      recordLapsOnJump_(from, dest);
      setSp('char-sprite', 'land');
      var cm = document.getElementById('center-msg');
      if(cm) cm.textContent = '传送到格 ' + dest;
      if(typeof triggerLandedCell_ === 'function') triggerLandedCell_(sourceLabel || '传送');
      else endTurn();
    }, 350);
  };
  window.jumpTo = jumpTo;
  window.onDiceMultChange_ = function(){
    var sel = document.getElementById('dice-mult-select');
    G.diceMult = parseInt(sel && sel.value, 10) || 1;
    updateMultUI_();
  };

  var _origEndTurn = endTurn;
  endTurn = function(){
    G._cardLandingTriggered = false;
    _origEndTurn();
    if(G.autoRoll && !isOverlayOpen_() && !G.pending){
      setTimeout(function(){ doRollV3_(); }, 650);
    }
  };
  window.endTurn = endTurn;

  var _origShowOv = showOv;
  showOv = function(opts){
    if(opts && (opts.type === '奖励格' || opts.cls === 'reward')) G._ovAllowAutoSkip = true;
    if(opts && opts.type === '惩罚格' && opts.btns && opts.btns.length === 2
      && G.autoRoll && G.effectSkip && G.autoUseItems
      && typeof countBackpackPeace_ === 'function' && countBackpackPeace_() > 0){
      usePeaceCharm_();
      closeOv();
      endTurn();
      setMsg('自动使用平安符，退后效果已抵消');
      return;
    }
    _origShowOv(opts);
    if(!G.autoRoll || !G.effectSkip || !opts || !opts.btns) return;
    if(G.frozen >= 99) return;
    if(opts.btns.length === 1){
      if(!G._ovAllowAutoSkip && opts.btns[0].k !== 'ok') return;
      var k1 = opts.btns[0].k;
      setTimeout(function(){ if(typeof runA === 'function') runA(k1); }, 380);
      return;
    }
    if(opts.btns.length === 2 && opts.btns[0].k === 'peace' && G.autoUseItems
      && typeof countBackpackPeace_ === 'function' && countBackpackPeace_() > 0){
      setTimeout(function(){ if(typeof runA === 'function') runA('peace'); }, 380);
    }
  };
  window.showOv = showOv;

  // 奖励倍数：包装 addRewardFromText_
  if(typeof window._bgV3PatchReward_ !== 'function'){
    window._bgV3PatchReward_ = function(){
      var orig = addRewardFromText_;
      addRewardFromText_ = function(text){
        var em = G._v3EffectMult || 1;
        for(var i = 0; i < em; i++) orig(text);
      };
      window.addRewardFromText_ = addRewardFromText_;
    };
  }
  window._bgV3PatchReward_();

  // ── Excel 存档 ──
  var _bgSaveIntroAction = null;
  window.showBGSaveIntro_ = function(title, body, action){
    _bgSaveIntroAction = action;
    var ov = document.getElementById('v3-alert-overlay');
    if(!ov){ if(action) action(); return; }
    document.getElementById('v3-alert-title').textContent = title;
    document.getElementById('v3-alert-body').textContent = body;
    ov.style.display = 'flex';
    window._v3AlertResolve = function(){
      if(_bgSaveIntroAction){ _bgSaveIntroAction(); _bgSaveIntroAction = null; }
    };
  };

  window.downloadBGSaveWithIntro_ = function(){
    var run = function(){ return window.downloadBGSave_(); };
    try{
      if(!localStorage.getItem('bgSaveDownloadIntro_v1')){
        if(typeof showBGSaveIntro_ === 'function'){
          showBGSaveIntro_('下载游玩存档', '将导出完整游玩数据为 Excel 存档，可用本游戏「读取存档」还原进度。', run);
          localStorage.setItem('bgSaveDownloadIntro_v1', '1');
          return;
        }
      }
    }catch(e){}
    return run();
  };
  window.importBGSaveWithIntro_ = function(){
    var run = function(){ return window.importGameSaveData_(); };
    try{
      if(!localStorage.getItem('bgSaveImportIntro_v1')){
        if(typeof showBGSaveIntro_ === 'function'){
          showBGSaveIntro_('读取存档', '请选择本游戏「下载游玩存档」导出的 Excel 文件；读取后将覆盖本机进度并尝试同步云端。', run);
          localStorage.setItem('bgSaveImportIntro_v1', '1');
          return;
        }
      }
    }catch(e){}
    return run();
  };

  window.downloadBGSave_ = async function(){
    if(typeof ExcelJS === 'undefined'){ alert('Excel 组件未加载，请刷新页面后重试'); return; }
    try{
      var wb = new ExcelJS.Workbook();
      wb.creator = '大富翁走格子';
      var ws = wb.addWorksheet('游玩存档');
      var rows = [
        ['类别', '项目', '数值'],
        ['基本', '论坛ID', G.userId || ''],
        ['基本', '论坛UID', G.forumUid || getLoginUid_()],
        ['基本', '圈数', G.lap || 0],
        ['基本', '当前位置', G.pos || 0],
        ['骰子', 'd4', G.dice[4] || 0],
        ['骰子', 'd6', G.dice[6] || 0],
        ['骰子', 'd8', G.dice[8] || 0],
        ['骰子', 'd10', G.dice[10] || 0],
        ['骰子', 'd12', G.dice[12] || 0],
        ['累计', '节操', G.rewards.seiso || 0],
        ['累计', '羽毛', G.rewards.feather || 0],
        ['未兑换', '回复', G.forumRemainder.replies || 0],
        ['未兑换', '被引用', G.forumRemainder.citations || 0],
        ['导出', '版本', BG_V3_VERSION]
      ];
      var fullG = Object.assign({}, G);
      __appendPortableSaveRows(rows, 'board_game', fullG);
      rows.forEach(function(r){ ws.addRow(r); });
      ws.getColumn(1).width = 14;
      ws.getColumn(2).width = 22;
      ws.getColumn(3).width = 52;
      ws.eachRow(function(row){ row.eachCell(function(cell){ cell.protection = { locked: true }; }); });
      await ws.protect(BG_SAVE_XLSX_PASSWORD, {
        selectLockedCells: true, selectUnlockedCells: false,
        formatCells: false, formatColumns: false, formatRows: false,
        insertColumns: false, insertRows: false, insertHyperlinks: false,
        deleteColumns: false, deleteRows: false, sort: false, autoFilter: false, pivotTables: false
      });
      var buf = await wb.xlsx.writeBuffer();
      var blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      var a = document.createElement('a');
      var url = URL.createObjectURL(blob);
      a.href = url;
      a.download = 'board-game-存档_' + (G.userId || 'player') + '_' + new Date().toISOString().slice(0, 10) + '.xlsx';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function(){ URL.revokeObjectURL(url); }, 1500);
      setMsg('📥 游玩存档已下载');
    }catch(e){ alert('导出失败：' + e.message); }
  };

  downloadBGData_ = function(){
    if(typeof ExcelJS !== 'undefined') return window.downloadBGSave_();
    alert('请使用「下载游玩存档」导出 xlsx（需联网加载 Excel 组件）');
  };
  window.downloadBGData_ = downloadBGData_;

  async function loadSpriteSheet_(){
    if(typeof ExcelJS === 'undefined' || typeof BG_CELL_ICON_URLS === 'undefined') return;
    try{
      var resp = await fetch(BG_SPRITE_XLSX);
      if(!resp.ok) return;
      var buf = await resp.arrayBuffer();
      var wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buf);
      var ws = wb.getWorksheet('board_game') || wb.worksheets[0];
      if(!ws) return;
      ws.eachRow(function(row){
        var k = String(row.getCell(1).value || '').trim();
        var v = String(row.getCell(2).value || '').trim();
        if(k && v && v.indexOf('http') === 0) BG_CELL_ICON_URLS[k] = v;
      });
      if(typeof buildBoard === 'function' && document.getElementById('screen-main').classList.contains('active')){
        buildBoard(); hlCell(G.pos); charMove(G.pos, true); restoreBoardCharToken_();
      }
    }catch(e){ console.warn('IMG.xlsx', e); }
  }

  function syncCloudBoardStateOnLogin_(){
    if(typeof fetchBoardStateFromCloud_!=='function' || typeof applyCloudBoardState_!=='function') return;
    var attempt = 0;
    function go(){
      fetchBoardStateFromCloud_().then(function(d){
        if(d && d.ok){
          if(d.found) applyCloudBoardState_(d);
          else try{ if(window.G){ G.__cloudChecked=true; G.__cloudHasRecord=false; G.__cloudStateMerged=true; G.__cloudNoRecord=true; } }catch(e){}
          return;
        }
        if(++attempt < 3) setTimeout(go, 1500 * attempt);
      }).catch(function(){ if(++attempt < 3) setTimeout(go, 1500 * attempt); });
    }
    go();
  }

  var _origS2 = s2Start;
  s2Start = function(){
    loadV3State_(G.userId);
    var _hadBoardLayout = false;
    try{ _hadBoardLayout = !!(typeof loadBoardLayout_==='function' && loadBoardLayout_()); }catch(e){}
    try{ if(!_hadBoardLayout && (G.lap||0) >= 5 && typeof saveBoardLayout_==='function') saveBoardLayout_(); }catch(e){}
    G.forumUid = getLoginUid_() || G.forumUid;
    _origS2();
    try{ if(typeof loadBoardLayout_==='function'){ loadBoardLayout_(); if(typeof buildBoard==='function'){ buildBoard(); if(typeof hlCell==='function') hlCell(G.pos||0); if(typeof charMove==='function') charMove(G.pos||0,true); } } }catch(e){}
    // 恢復本地保存的狀態（防止F5/重新登入規避凍結/任務）
    try{ if(typeof loadPos==='function'){ var sp=loadPos(G.userId); if(sp!=null && !isNaN(sp)) G.pos=Math.max(0,Math.min((typeof BOARD!=='undefined'?BOARD.length-1:27),sp)); } }catch(e){}
    try{ if(typeof charMove==='function') charMove(G.pos||0,true); if(typeof hlCell==='function') hlCell(G.pos||0); }catch(e){}
    updateDiceUI(); updateBar(); updateBackpackBtn(); if(typeof updateRewardBar_==='function') updateRewardBar_();
    updateLapUI_(); updateMultUI_(); renderRewardPanel_(); renderWarmthBar_(); updateForumRemainderUI_();
    if(G.frozen>0){ try{ if(typeof showFreezeOv==='function') showFreezeOv(); }catch(e){} }
    runTutorial_();
    // 先拉雲端合併，再存檔；避免新裝置/Edge 先把空狀態覆蓋雲端
    try{ syncCloudBoardStateOnLogin_(); }catch(e){}
  };
  window.s2Start = s2Start;

  var _origUseBalance = useBalance;
  useBalance = function(){
    loadV3State_(G.userId);
    var _hadBoardLayout = false;
    try{ _hadBoardLayout = !!(typeof loadBoardLayout_==='function' && loadBoardLayout_()); }catch(e){}
    try{ if(!_hadBoardLayout && (G.lap||0) >= 5 && typeof saveBoardLayout_==='function') saveBoardLayout_(); }catch(e){}
    G.forumUid = getLoginUid_() || G.forumUid;
    _origUseBalance();
    try{ if(typeof loadBoardLayout_==='function'){ loadBoardLayout_(); if(typeof buildBoard==='function'){ buildBoard(); if(typeof hlCell==='function') hlCell(G.pos||0); if(typeof charMove==='function') charMove(G.pos||0,true); } } }catch(e){}
    try{ if(typeof loadPos==='function'){ var sp=loadPos(G.userId); if(sp!=null && !isNaN(sp)) G.pos=Math.max(0,Math.min((typeof BOARD!=='undefined'?BOARD.length-1:27),sp)); } }catch(e){}
    try{ if(typeof charMove==='function') charMove(G.pos||0,true); if(typeof hlCell==='function') hlCell(G.pos||0); }catch(e){}
    updateDiceUI(); updateBar(); updateBackpackBtn(); if(typeof updateRewardBar_==='function') updateRewardBar_();
    updateLapUI_(); updateMultUI_(); renderRewardPanel_(); renderWarmthBar_(); updateForumRemainderUI_();
    if(G.frozen>0){ try{ if(typeof showFreezeOv==='function') showFreezeOv(); }catch(e){} }
    runTutorial_();
    try{ syncCloudBoardStateOnLogin_(); }catch(e){}
  };
  window.useBalance = useBalance;

  var _origUpdateBar = updateBar;
  updateBar = function(){
    _origUpdateBar();
    updateLapUI_(); renderRewardPanel_(); renderWarmthBar_(); saveV3State_();
  };
  window.updateBar = updateBar;

  window.renderRewardPanel_ = renderRewardPanel_;
  window.renderWarmthBar_ = renderWarmthBar_;
  window.updateForumRemainderUI_ = updateForumRemainderUI_;
  window.updateLapBackground_ = updateLapBackground_;
  window.updateLapUI_ = updateLapUI_;
  window.lapBackgroundUrl_ = lapBackgroundUrl_;
  window.saveV3State_ = saveV3State_;

      function bgAdminIsMode_(){
    try{ return new URLSearchParams(location.search||'').get('admin') === '1'; }catch(e){ return false; }
  }
  function bgAdminGetToken_(){
    try{ return String(localStorage.getItem('bgame_admin_token_v1')||'').trim(); }catch(e){ return ''; }
  }
  function bgAdminSetToken_(v){
    try{
      var s=String(v||'').trim();
      if(s) localStorage.setItem('bgame_admin_token_v1', s);
      else localStorage.removeItem('bgame_admin_token_v1');
    }catch(e){}
  }
  function bgAdminMsg_(text, ok){
    var el=document.getElementById('bg-admin-msg');
    if(el){ el.style.color = ok ? '#b8f5c8' : '#ffd6d6'; el.textContent = String(text||''); }
  }
  function bgAdminVal_(id){
    var el=document.getElementById(id); if(!el) return 0;
    var n=parseInt(el.value,10); return isNaN(n)?0:Math.max(0,n);
  }
  function bgAdminSetVal_(id, v){
    var el=document.getElementById(id); if(!el) return;
    el.value = (v===null||v===undefined||v==='') ? '' : String(Math.max(0,parseInt(v,10)||0));
  }
  function bgAdminCollect_(){
    return {
      lap: bgAdminVal_('bg-ad-lap'),
      pos: bgAdminVal_('bg-ad-pos'),
      seiso: bgAdminVal_('bg-ad-seiso'),
      feather: bgAdminVal_('bg-ad-feather'),
      coins: bgAdminVal_('bg-ad-coins'),
      bank: bgAdminVal_('bg-ad-bank'),
      frozen: bgAdminVal_('bg-ad-frozen'),
      d4: bgAdminVal_('bg-ad-d4'),
      d6: bgAdminVal_('bg-ad-d6'),
      d8: bgAdminVal_('bg-ad-d8'),
      d10: bgAdminVal_('bg-ad-d10'),
      d12: bgAdminVal_('bg-ad-d12')
    };
  }
  function bgAdminFill_(src){
    src = src || {};
    bgAdminSetVal_('bg-ad-lap', src.lap);
    bgAdminSetVal_('bg-ad-pos', src.pos);
    bgAdminSetVal_('bg-ad-seiso', src.seiso);
    bgAdminSetVal_('bg-ad-feather', src.feather);
    bgAdminSetVal_('bg-ad-coins', src.coins);
    bgAdminSetVal_('bg-ad-bank', src.bank);
    bgAdminSetVal_('bg-ad-frozen', src.frozen);
    bgAdminSetVal_('bg-ad-d4', src.d4);
    bgAdminSetVal_('bg-ad-d6', src.d6);
    bgAdminSetVal_('bg-ad-d8', src.d8);
    bgAdminSetVal_('bg-ad-d10', src.d10);
    bgAdminSetVal_('bg-ad-d12', src.d12);
  }
  function bgAdminRefreshVisibility_(){
    var btn=document.getElementById('bg-admin-btn');
    if(btn) btn.style.display = bgAdminIsMode_() ? '' : 'none';
  }
  try{ document.addEventListener('DOMContentLoaded', bgAdminRefreshVisibility_); setTimeout(bgAdminRefreshVisibility_, 0); }catch(e){}
  window.bgAdminOpenPanel_ = function(){
    if(!bgAdminIsMode_()){ alert('管理員模式未啟用。請在網址加上 ?admin=1'); return; }
    var m=document.getElementById('bg-admin-modal'); if(!m) return;
    m.style.display='flex';
    var idEl=document.getElementById('bg-admin-id'); if(idEl) idEl.textContent = (window.G && G.userId) ? String(G.userId) : '—';
    var tEl=document.getElementById('bg-admin-target'); if(tEl && !tEl.value) tEl.value = (window.G && G.userId) ? String(G.userId) : '';
    var kEl=document.getElementById('bg-admin-key'); if(kEl && !kEl.value) kEl.value = bgAdminGetToken_();
    bgAdminMsg_('可先讀取雲端，再調整數值。寫入雲端會記錄到 GAS「大富翁管理员操作记录」。', true);
  };
  window.bgAdminClosePanel_ = function(){ var m=document.getElementById('bg-admin-modal'); if(m) m.style.display='none'; };
  window.bgAdminFillFromLocal_ = function(){
    try{
      if(!window.G){ bgAdminMsg_('本機沒有 G 狀態。', false); return; }
      var d = (G.dice&&typeof G.dice==='object') ? G.dice : {};
      bgAdminFill_({
        lap: G.lap||0, pos:G.pos||0, seiso:(G.rewards&&G.rewards.seiso)||0, feather:(G.rewards&&G.rewards.feather)||0,
        coins:(window.MG&&MG.coins)||0, bank:(window.MG&&MG.bank)||0, frozen:G.frozen||0,
        d4:d[4]||0, d6:d[6]||0, d8:d[8]||0, d10:d[10]||0, d12:d[12]||0
      });
      bgAdminMsg_('已填入目前本機數值（可直接修改後寫入雲端）。', true);
    }catch(e){ bgAdminMsg_('填入本機失敗：'+e.message, false); }
  };

  async function bgAdminFetchCloudState_(targetId){
    var _jsonp = (typeof _bgGasJsonp_==='function') ? _bgGasJsonp_ : (typeof _mgJsonp==='function' ? _mgJsonp : null);
    if(!_jsonp) throw new Error('no_jsonp_helper');
    var r = await _jsonp({action:'board_state', user_id:String(targetId||''), id:String(targetId||'')}, 15000);
    if(!r || !r.ok) throw new Error((r&&r.error)||'cloud_read_failed');
    return r;
  }
  window.bgAdminLoadCloud_ = async function(){
    try{
      var target = String((document.getElementById('bg-admin-target')||{}).value||'').trim() || String((window.G&&G.userId)||'').trim();
      if(!target){ bgAdminMsg_('請先登入或輸入目標玩家 ID。', false); return; }
      var tEl=document.getElementById('bg-admin-target'); if(tEl && !tEl.value) tEl.value = target;
      bgAdminMsg_('正在讀取雲端…', true);
      var data = await bgAdminFetchCloudState_(target);
      window.__bgAdminLastCloud = data;
      if(!data.found || !data.row){
        document.getElementById('bg-cloud-guard-msg');
        var box=document.getElementById('bg-admin-cloud'); if(box) box.textContent='雲端找不到此玩家（board_state not found）。可手動填值後建立/覆蓋。';
        bgAdminFill_({lap:0,pos:0,seiso:0,feather:0,coins:0,bank:0,frozen:0,d4:0,d6:0,d8:0,d10:0,d12:0});
        bgAdminMsg_('雲端無紀錄，可手動建立。', true);
        return;
      }
      var r=data.row||{}; var ex=r.extra||{}; var d=(ex.dice&&typeof ex.dice==='object')?ex.dice:{};
      var coins = (r.coins!=null && !isNaN(parseInt(r.coins,10))) ? parseInt(r.coins,10) : ((ex.coins!=null)?parseInt(ex.coins,10):0);
      var bank  = (r.bank!=null  && !isNaN(parseInt(r.bank,10)))  ? parseInt(r.bank,10)  : ((ex.bank!=null)?parseInt(ex.bank,10):0);
      bgAdminFill_({
        lap:r.lap||0, pos:r.pos||((ex.pos!=null)?ex.pos:0), seiso:r.seiso||0, feather:r.feather||0,
        coins:coins||0, bank:bank||0, frozen:(ex.frozen!=null?ex.frozen:0),
        d4:d[4]||0, d6:d[6]||0, d8:d[8]||0, d10:d[10]||0, d12:d[12]||0
      });
      var box=document.getElementById('bg-admin-cloud');
      if(box) box.textContent = '雲端：ID='+String(r.id||target)+' | 圈數='+String(r.lap||0)+' | 位置='+String(r.pos||((ex.pos!=null)?ex.pos:0))+' | 節操='+String(r.seiso||0)+' | 羽毛='+String(r.feather||0)+' | 金幣='+String(coins||0)+' | 銀行='+String(bank||0)+' | 凍結='+String((ex.frozen!=null?ex.frozen:0))+' | schema=' + String(r.schema||data.schema||'');
      bgAdminMsg_('已讀取雲端資料。可修改後執行覆蓋（允許調低）。', true);
    }catch(e){ bgAdminMsg_('讀取雲端失敗：'+(e&&e.message||e), false); }
  };

  function bgAdminBuildOverrideRow_(targetId, vals, cloudRow){
    var base = (cloudRow && typeof cloudRow==='object') ? JSON.parse(JSON.stringify(cloudRow)) : {id:targetId, extra:{}, medals:{}};
    var ex = (base.extra && typeof base.extra==='object') ? base.extra : {};
    ex.pos = vals.pos;
    ex.frozen = vals.frozen;
    ex.dice = {4:vals.d4,6:vals.d6,8:vals.d8,10:vals.d10,12:vals.d12};
    ex.rewards = Object.assign({}, ex.rewards||{}, {seiso:vals.seiso, feather:vals.feather});
    ex.coins = vals.coins;
    ex.bank = vals.bank;
    ex.netWorth = vals.coins + vals.bank;
    ex.mg = (ex.mg && typeof ex.mg==='object') ? ex.mg : {};
    ex.mg.coins = vals.coins;
    ex.mg.bank = vals.bank;
    ex.mg.lastLap = vals.lap;
    ex.mg.stats = (ex.mg.stats && typeof ex.mg.stats==='object') ? ex.mg.stats : {};
    ex.mg.stats.laps = vals.lap;
    ex._adminOverride = { at: Date.now(), by: String((window.G&&G.userId)||''), reason: String((document.getElementById('bg-admin-reason')||{}).value||'').trim() };
    base.extra = ex;
    base.row = base.row || {};
    base.row.lap = vals.lap;
    base.row.pos = vals.pos;
    base.row.seiso = vals.seiso;
    base.row.feather = vals.feather;
    base.row.coins = vals.coins;
    base.row.bank = vals.bank;
    base.row.medals = (base.medals && typeof base.medals==='object') ? base.medals : ((ex.medals&&typeof ex.medals==='object')?ex.medals:{});
    base.found = true; base.ok = true;
    return base;
  }

  function bgAdminApplyLocal_(vals, cloudData){
    if(!window.G) throw new Error('no_local_state');
    var target = String((document.getElementById('bg-admin-target')||{}).value||'').trim();
    if(String(G.userId||'').trim() !== target) throw new Error('target_must_be_current_login');
    var maxPos = (typeof BOARD!=='undefined' && BOARD && BOARD.length) ? (BOARD.length-1) : 27;
    G.lap = Math.max(0, parseInt(vals.lap,10)||0);
    G.pos = Math.max(0, Math.min(maxPos, parseInt(vals.pos,10)||0));
    G.frozen = Math.max(0, parseInt(vals.frozen,10)||0);
    G.rewards = G.rewards || {seiso:0,feather:0};
    G.rewards.seiso = Math.max(0, parseInt(vals.seiso,10)||0);
    G.rewards.feather = Math.max(0, parseInt(vals.feather,10)||0);
    G.dice = G.dice || {4:0,6:0,8:0,10:0,12:0};
    G.dice[4]=Math.max(0,parseInt(vals.d4,10)||0); G.dice[6]=Math.max(0,parseInt(vals.d6,10)||0); G.dice[8]=Math.max(0,parseInt(vals.d8,10)||0); G.dice[10]=Math.max(0,parseInt(vals.d10,10)||0); G.dice[12]=Math.max(0,parseInt(vals.d12,10)||0);
    try{ if(window.__setBGImportOverride) window.__setBGImportOverride({lap:G.lap, coins:Math.max(0,parseInt(vals.coins,10)||0), bank:Math.max(0,parseInt(vals.bank,10)||0), at:Date.now(), byAdmin:true}); }catch(e){}
    try{ if(window.MG){ MG.coins=Math.max(0,parseInt(vals.coins,10)||0); MG.bank=Math.max(0,parseInt(vals.bank,10)||0); MG.lastLap=G.lap; MG.laps=G.lap; MG.stats=MG.stats||{}; MG.stats.laps=G.lap; if(MG.tasks&&typeof MG.tasks==='object') MG.tasks.laps=G.lap; if(typeof window.saveMG==='function') window.saveMG(); } }catch(e){}
    try{ if(typeof window.bgResetCloudGuard_==='function') window.bgResetCloudGuard_(G.lap); }catch(e){}
    try{ if(window.G){ G.__cloudChecked=true; G.__cloudHasRecord=!!(cloudData&&cloudData.found); G.__cloudStateMerged=true; G.__cloudMergedAt=Date.now(); } }catch(e){}
    try{ if(typeof savePos==='function') savePos(G.userId, G.pos||0); }catch(e){}
    try{ if(typeof saveV3State_==='function') saveV3State_(); }catch(e){}
    try{ if(typeof saveBalance==='function') saveBalance(); }catch(e){}
    try{ if(typeof charMove==='function') charMove(G.pos||0,true); if(typeof hlCell==='function') hlCell(G.pos||0); }catch(e){}
    try{ if(typeof updateDiceUI==='function') updateDiceUI(); if(typeof updateBar==='function') updateBar(); if(typeof updateBackpackBtn==='function') updateBackpackBtn(); if(typeof updateRewardBar_==='function') updateRewardBar_(); if(typeof renderV3_==='function') renderV3_(); }catch(e){}
    try{ var msg=document.getElementById('bg-cloud-guard-msg'); if(msg){ msg.style.display='none'; msg.textContent=''; } }catch(e){}
  }

  window.bgAdminApplyCloudToLocal_ = async function(){
    try{
      if(!bgAdminIsMode_()) return;
      var target = String((document.getElementById('bg-admin-target')||{}).value||'').trim() || String((window.G&&G.userId)||'').trim();
      if(!target){ bgAdminMsg_('請先登入或輸入目標玩家 ID。', false); return; }
      var tEl=document.getElementById('bg-admin-target'); if(tEl && !tEl.value) tEl.value = target;
      if(String((window.G&&G.userId)||'').trim() !== target){ bgAdminMsg_('此操作會改本機畫面，只能對「目前登入中的同一個 ID」使用。請先登入該 ID。', false); return; }
      var vals = bgAdminCollect_();
      var ok = confirm('確定要用這組數值覆蓋本機嗎？\n\n目標：'+target+'\n圈數='+vals.lap+' 位置='+vals.pos+'\n節操='+vals.seiso+' 羽毛='+vals.feather+'\n金幣='+vals.coins+' 銀行='+vals.bank+' 凍結='+vals.frozen+'\n\n此操作允許調低，並會設定讀檔覆蓋鎖定避免被舊雲端拉回。');
      if(!ok) return;
      bgAdminApplyLocal_(vals, window.__bgAdminLastCloud||null);
      bgAdminMsg_('已覆蓋本機。若要讓雲端也一致，請再按「寫入雲端」。', true);
    }catch(e){ bgAdminMsg_('覆蓋本機失敗：'+(e&&e.message||e), false); }
  };

  window.bgAdminPushToCloud_ = async function(applyLocal){
    try{
      if(!bgAdminIsMode_()) return;
      var target = String((document.getElementById('bg-admin-target')||{}).value||'').trim() || String((window.G&&G.userId)||'').trim();
      if(!target){ bgAdminMsg_('請先登入或輸入目標玩家 ID。', false); return; }
      var tEl=document.getElementById('bg-admin-target'); if(tEl && !tEl.value) tEl.value = target;
      var token = String((document.getElementById('bg-admin-key')||{}).value||'').trim();
      if(!token){ bgAdminMsg_('請輸入管理員金鑰（BG_ADMIN_TOKEN）。', false); return; }
      bgAdminSetToken_(token);
      var vals = bgAdminCollect_();
      var reason = String((document.getElementById('bg-admin-reason')||{}).value||'').trim();
      var summary = '確定要寫入雲端嗎？\n\n目標：'+target+'\n圈數='+vals.lap+' 位置='+vals.pos+' 凍結='+vals.frozen+'\n節操='+vals.seiso+' 羽毛='+vals.feather+'\n金幣='+vals.coins+' 銀行='+vals.bank+'\n骰子 d4='+vals.d4+' d6='+vals.d6+' d8='+vals.d8+' d10='+vals.d10+' d12='+vals.d12+'\n\n此操作會以管理員權限精確覆蓋雲端（可調低），並寫入操作紀錄。';
      if(applyLocal) summary += '\n\n寫入成功後會同時覆蓋本機。';
      if(!confirm(summary)) return;
      bgAdminMsg_('正在寫入雲端…', true);

      // 以雲端現有 extra 為底，避免清空背包/MG/獎勵等欄位；再套用管理員指定值
      var cloud = window.__bgAdminLastCloud;
      if(!cloud || !cloud.row || String((cloud.row&&cloud.row.id)||'') !== target){
        try{ cloud = await bgAdminFetchCloudState_(target); window.__bgAdminLastCloud = cloud; }catch(e){ cloud = cloud || null; }
      }
      var baseRow = (cloud && cloud.row) ? cloud.row : {id:target, extra:{}, medals:{}};
      var extra = (baseRow.extra && typeof baseRow.extra==='object') ? JSON.parse(JSON.stringify(baseRow.extra)) : {};
      extra.pos = vals.pos;
      extra.frozen = vals.frozen;
      extra.dice = {4:vals.d4,6:vals.d6,8:vals.d8,10:vals.d10,12:vals.d12};
      extra.rewards = Object.assign({}, extra.rewards||{}, {seiso:vals.seiso, feather:vals.feather});
      extra.coins = vals.coins; extra.bank = vals.bank; extra.netWorth = vals.coins + vals.bank;
      extra.mg = (extra.mg && typeof extra.mg==='object') ? extra.mg : {};
      extra.mg.coins = vals.coins; extra.mg.bank = vals.bank; extra.mg.lastLap = vals.lap;
      extra.mg.laps = vals.lap;
      extra.mg.stats = (extra.mg.stats && typeof extra.mg.stats==='object') ? extra.mg.stats : {};
      extra.mg.stats.laps = vals.lap;
      if(extra.mg.tasks && typeof extra.mg.tasks === 'object') extra.mg.tasks.laps = vals.lap;
      extra.lap = vals.lap;
      extra._adminOverride = { at: Date.now(), by: String((window.G&&G.userId)||''), reason: reason, values: vals };

      var payload = {
        action:'admin_board_override',
        admin_id:String((window.G&&G.userId)||''),
        admin_token:token,
        user_id:target,
        forum_uid:String((baseRow.forum_uid)||''),
        lap:String(vals.lap), pos:String(vals.pos), seiso:String(vals.seiso), feather:String(vals.feather),
        coins:String(vals.coins), bank:String(vals.bank), net_worth:String(vals.coins+vals.bank),
        replies_rem:String(parseInt(extra.forumRemainder&&extra.forumRemainder.replies,10)||0),
        citations_rem:String(parseInt(extra.forumRemainder&&extra.forumRemainder.citations,10)||0),
        d4:String(vals.d4), d6:String(vals.d6), d8:String(vals.d8), d10:String(vals.d10), d12:String(vals.d12),
        reason:reason,
        medals: JSON.stringify(baseRow.medals || extra.medals || {}),
        extra: JSON.stringify(extra)
      };

      var resp = null;
      try {
        var _jsonp2 = (typeof _bgGasJsonp_==='function') ? _bgGasJsonp_ : (typeof _mgJsonp==='function' ? _mgJsonp : null);
      if(!_jsonp2) throw new Error('no_jsonp_helper');
      resp = await _jsonp2(payload, 20000);
      } catch(e) {
        // fallback: Image beacon (no response) — 只在 JSONP 失敗時提示
        throw e;
      }
      if(!resp || !resp.ok){
        throw new Error((resp && (resp.error||resp.message)) || 'admin_write_failed');
      }

      window.__bgAdminLastCloud = { ok:true, found:true, row:{ id:target, forum_uid:payload.forum_uid, lap:vals.lap, pos:vals.pos, seiso:vals.seiso, feather:vals.feather, coins:vals.coins, bank:vals.bank, medals:JSON.parse(payload.medals||'{}'), extra:extra, schema:resp.schema||'board-prog-v11-20261225' } };

      if(applyLocal && String((window.G&&G.userId)||'').trim() === target){
        bgAdminApplyLocal_(vals, window.__bgAdminLastCloud);
      }
      bgAdminMsg_('雲端寫入成功。' + (applyLocal ? ' 本機也已同步。' : '（未覆蓋本機）'), true);
      try{
        var box=document.getElementById('bg-admin-cloud');
        if(box) box.textContent = '已寫入雲端：ID='+target+' | 圈數='+vals.lap+' | 位置='+vals.pos+' | 節操='+vals.seiso+' | 羽毛='+vals.feather+' | 金幣='+vals.coins+' | 銀行='+vals.bank+' | 凍結='+vals.frozen;
      }catch(e){}
      alert('雲端寫入成功。\n\n目標：'+target+'\n圈數='+vals.lap+' 位置='+vals.pos+'\n金幣='+vals.coins+' 銀行='+vals.bank);
    }catch(e){
      console.error('[bgAdminPushToCloud_]', e);
      bgAdminMsg_('寫入雲端失敗：'+(e&&e.message||e)+'。請確認已部署新版 GAS、BG_ADMIN_IDS/BG_ADMIN_TOKEN 已設定、且金鑰正確。', false);
    }
  };

  window.bgPullFromCloud_ = async function(){
    try{
      if(!window.G || !G.userId){
        alert('請先登入，才能從雲端拉取資料。');
        return;
      }
      var ok = confirm('確定要從雲端拉取資料嗎？\n\n預設模式：以雲端/本機「較大值」合併（圈數/金幣/銀行/骰子/獎勵等），避免覆蓋較新進度。\n\n若你剛手動讀檔調低圈數，這次拉取會清除「讀檔覆蓋鎖定」。\n\n按「確定」後可再選擇是否改為「強制以雲端為準（可調低）」。');
      if(!ok) return;
      var forceCloud = confirm('要「強制以雲端為準」嗎？\n\n【確定】= 強制以雲端資料覆蓋本機（可調低圈數/金幣/銀行/骰子/位置/凍結等，適合管理員已修正雲端時使用）\n【取消】= 一般合併（取較大值，不調低）');
      try{ if(typeof window.__clearBGImportOverride==='function') window.__clearBGImportOverride(); }catch(e){}
      try{ if(typeof window.bgResetCloudGuard_==='function') window.bgResetCloudGuard_(Math.max(0,parseInt(G.lap,10)||0)); }catch(e){}
      try{ if(window.G){ G.__cloudStateMerged = false; G.__cloudChecked = false; } }catch(e){}
      if(typeof window.showV3Alert_==='function') window.showV3Alert_('☁️ 正在從雲端拉取', '正在讀取雲端資料，請稍候…' + (forceCloud ? '\n（模式：強制以雲端為準）' : '\n（模式：取較大值合併）'));
      var data = await (window.fetchBoardStateFromCloud_ ? window.fetchBoardStateFromCloud_() : Promise.reject(new Error('cloud fetch unavailable')));
      try{ if(typeof window.closeV3Alert_==='function') window.closeV3Alert_(); }catch(e){}
      if(!data || !data.ok || !data.found || !data.row){
        if(typeof window.showV3Alert_==='function') await window.showV3Alert_('☁️ 云端拉取', '云端没有找到这個 ID 的记录（或读取失败）。');
        else alert('云端没有找到记录（或读取失败）。');
        return;
      }
      var r = data.row || {};
      var ex = r.extra || {};
      // 数值类：預設取較大值；forceCloud 時以雲端為準（可調低）
      var cloudLap = Math.max(0, parseInt(r.lap,10)||0);
      var localLap = Math.max(0, parseInt(G.lap,10)||0);
      var pickNum = function(cloudVal, localVal, fallback){
        var cv = (cloudVal!=null && !isNaN(parseInt(cloudVal,10))) ? parseInt(cloudVal,10) : null;
        var lv = (localVal!=null && !isNaN(parseInt(localVal,10))) ? parseInt(localVal,10) : (fallback||0);
        if(forceCloud) return (cv==null ? lv : cv);
        if(cv==null) return lv;
        return Math.max(lv, cv);
      };
      G.lap = forceCloud ? cloudLap : Math.max(localLap, cloudLap);
      if(ex.pos != null && !isNaN(parseInt(ex.pos,10))){
        var cPos = Math.max(0, Math.min((typeof BOARD!=='undefined'?BOARD.length-1:27), parseInt(ex.pos,10)||0));
        // 若云端圈数更高或相同且位置有效，用云端位置；若云端明显更旧则保留本地
        if(forceCloud) G.pos = cPos;
        else if(cloudLap > localLap) G.pos = cPos;
        else if(cloudLap === localLap) G.pos = (localLap===0 && (G.pos||0)>0 && cPos===0) ? (G.pos||0) : cPos;
      } else if(forceCloud && r.pos != null && !isNaN(parseInt(r.pos,10))){
        G.pos = Math.max(0, Math.min((typeof BOARD!=='undefined'?BOARD.length-1:27), parseInt(r.pos,10)||0));
      }
      if(ex.frozen != null){ var cf = Math.max(0, parseInt(ex.frozen,10)||0); var _cfMax2 = 1 + Math.floor(Math.max(0, parseInt(G.lap,10)||0) / 5); if(cf >= 99 && G.forumTask){} else if(cf > _cfMax2 && cf < 99) cf = _cfMax2; if(forceCloud || cloudLap >= localLap) G.frozen = cf; }
      if(ex.frozenAt != null && (forceCloud || cloudLap >= localLap)) G.frozenAt = parseInt(ex.frozenAt,10)||0;
      if(ex.frozenForumBaseline && typeof ex.frozenForumBaseline==='object') G.frozenForumBaseline = ex.frozenForumBaseline;
      if(ex.dice && typeof ex.dice==='object'){
        var dkeys=['4','6','8','10','12'];
        dkeys.forEach(function(k){ var cv=parseInt(ex.dice[k],10)||0; var lv=parseInt((G.dice||{})[k],10)||0; if(!G.dice) G.dice={4:0,6:0,8:0,10:0,12:0}; G.dice[k]= forceCloud ? cv : Math.max(cv, lv); });
      } else if(forceCloud){
        G.dice = {4:0,6:0,8:0,10:0,12:0};
      }
      if(Array.isArray(ex.backpack)){
        // 背包难以逐项比大小：若云端圈数/进度更高则用云端；否则保留本地较多的一方
        if(forceCloud || cloudLap > localLap || (cloudLap===localLap && ex.backpack.length > (G.backpack||[]).length)) G.backpack = ex.backpack;
      }
      if(ex.rewards && typeof ex.rewards==='object'){
        G.rewards = G.rewards || {seiso:0,feather:0};
        G.rewards.seiso = forceCloud ? (parseInt(ex.rewards.seiso,10)||0) : Math.max(parseInt(G.rewards.seiso,10)||0, parseInt(ex.rewards.seiso,10)||0);
        G.rewards.feather = forceCloud ? (parseInt(ex.rewards.feather,10)||0) : Math.max(parseInt(G.rewards.feather,10)||0, parseInt(ex.rewards.feather,10)||0);
      }
      if(ex.forumRemainder && typeof ex.forumRemainder==='object'){
        G.forumRemainder = G.forumRemainder || {replies:0,citations:0};
        G.forumRemainder.replies = forceCloud ? (parseInt(ex.forumRemainder.replies,10)||0) : Math.max(parseInt(G.forumRemainder.replies,10)||0, parseInt(ex.forumRemainder.replies,10)||0);
        G.forumRemainder.citations = forceCloud ? (parseInt(ex.forumRemainder.citations,10)||0) : Math.max(parseInt(G.forumRemainder.citations,10)||0, parseInt(ex.forumRemainder.citations,10)||0);
      }
      if(ex.forumCreditedByDay && typeof ex.forumCreditedByDay==='object'){
        if(forceCloud){ G.forumCreditedByDay = Object.assign({}, ex.forumCreditedByDay); }
        else {
          var _lcbd = (G.forumCreditedByDay && typeof G.forumCreditedByDay==='object') ? G.forumCreditedByDay : {};
          var _ccbd = ex.forumCreditedByDay;
          var _mcbd = Object.assign({}, _ccbd, _lcbd);
          Object.keys(_ccbd).forEach(function(day){
            var lv=_lcbd[day], cv=_ccbd[day];
            if(lv && typeof lv==='object' && cv && typeof cv==='object'){
              _mcbd[day]=Object.assign({}, cv, lv);
              ['replies','citations','r','c','reply','citation'].forEach(function(k){ if(lv[k]!=null||cv[k]!=null) _mcbd[day][k]=Math.max(parseInt(lv[k],10)||0, parseInt(cv[k],10)||0); });
            }
          });
          G.forumCreditedByDay = _mcbd;
        }
      }
      if(ex.rollCount!=null) G.rollCount = forceCloud ? (parseInt(ex.rollCount,10)||0) : Math.max(parseInt(G.rollCount,10)||0, parseInt(ex.rollCount,10)||0);
      if(ex.moveCount!=null) G.moveCount = forceCloud ? (parseInt(ex.moveCount,10)||0) : Math.max(parseInt(G.moveCount,10)||0, parseInt(ex.moveCount,10)||0);
      // medals/unlocked 等进度（取更高/已解锁）
      var cloudMedals = (ex.medals && typeof ex.medals==='object') ? ex.medals : ((r.medals && typeof r.medals==='object') ? r.medals : null);
      // 兼容旧格式：extra 本身像 medals
      if(!cloudMedals && ex && typeof ex==='object' && ('permCurrent' in ex || 'legacyChances' in ex || 'tentacle30d' in ex)) cloudMedals = ex;
      if(cloudMedals){
        G.medals = {permCurrent:!!cloudMedals.permCurrent,legacyChances:0,letter30d:0,current30d:0,tentacle30d:0,log:[]};
        ['legacyChances','letter30d','current30d','tentacle30d'].forEach(function(k){ G.medals[k] = Math.max(0, parseInt(cloudMedals[k],10)||0); });
        G.medals.log = Array.isArray(cloudMedals.log) ? cloudMedals.log.slice(-80) : [];
      }
      if(Array.isArray(ex.boardLayout)){
        try{ if(typeof applyBoardLayoutData_==='function') applyBoardLayoutData_(ex.boardLayout); else if(typeof window.applyBoardLayoutData_==='function') window.applyBoardLayoutData_(ex.boardLayout); if(typeof saveBoardLayout_==='function') saveBoardLayout_(); }catch(e){}
      }
if(ex.unlocked && typeof ex.unlocked==='object'){
        G._v3Unlocked = G._v3Unlocked || {};
        Object.keys(ex.unlocked).forEach(function(k){ if(ex.unlocked[k]) G._v3Unlocked[k] = true; });
      }
      // MG 合并（預設取較高；forceCloud 以雲端為準，可調低）
      try{
        if(ex.mg && window.MG){
          var mg = ex.mg;
          if(typeof window.__mergeMGPortableData==='function') window.__mergeMGPortableData(mg, {preferLocal: !!forceCloud});
        }
        if(window.MG){
          var topCoins = (r.coins!=null && r.coins!=='') ? parseInt(r.coins,10) : NaN;
          var topBank  = (r.bank!=null  && r.bank!=='')  ? parseInt(r.bank,10)  : NaN;
          var exCoins = (ex.mg && ex.mg.coins!=null && !isNaN(parseInt(ex.mg.coins,10))) ? parseInt(ex.mg.coins,10) : NaN;
          var exBank  = (ex.mg && ex.mg.bank!=null  && !isNaN(parseInt(ex.mg.bank,10)))  ? parseInt(ex.mg.bank,10)  : NaN;
          if(forceCloud){
            if(!isNaN(topCoins)) MG.coins = topCoins; else if(!isNaN(exCoins)) MG.coins = exCoins;
            if(!isNaN(topBank))  MG.bank  = topBank;  else if(!isNaN(exBank))  MG.bank  = exBank;
          } else {
            if(!isNaN(exCoins)) MG.coins = Math.max(parseInt(MG.coins,10)||0, exCoins);
            if(!isNaN(exBank))  MG.bank  = Math.max(parseInt(MG.bank,10)||0,  exBank);
            if(!isNaN(topCoins)) MG.coins = Math.max(parseInt(MG.coins,10)||0, topCoins);
            if(!isNaN(topBank))  MG.bank  = Math.max(parseInt(MG.bank,10)||0,  topBank);
          }
          // 再从排行榜/进度表拉 coins/bank（用户手动改试算表时通常在这里）
          try{
            var cb = await (window.fetchCloudCoinsBank_ ? window.fetchCloudCoinsBank_() : null);
            if(cb){
              if(forceCloud){
                if(cb.coins!=null && !isNaN(parseInt(cb.coins,10))) MG.coins = parseInt(cb.coins,10);
                if(cb.bank!=null  && !isNaN(parseInt(cb.bank,10)))  MG.bank  = parseInt(cb.bank,10);
              } else {
                if(cb.coins!=null) MG.coins = Math.max(parseInt(MG.coins,10)||0, parseInt(cb.coins,10)||0);
                if(cb.bank!=null)  MG.bank  = Math.max(parseInt(MG.bank,10)||0,  parseInt(cb.bank,10)||0);
              }
            }
          }catch(e){}
          MG.lastLap = forceCloud ? cloudLap : Math.max(parseInt(MG.lastLap,10)||0, cloudLap);
          MG.laps = forceCloud ? cloudLap : Math.max(parseInt(MG.laps,10)||0, cloudLap);
          MG.stats = MG.stats || {};
          MG.stats.laps = forceCloud ? cloudLap : Math.max(parseInt(MG.stats.laps,10)||0, cloudLap);
          if(MG.tasks && typeof MG.tasks==='object') MG.tasks.laps = forceCloud ? cloudLap : Math.max(parseInt(MG.tasks.laps,10)||0, cloudLap);
          if(typeof window.saveMG==='function') window.saveMG();
        }
      }catch(e){}
      if(forceCloud){
        try{ if(window.__setBGImportOverride) window.__setBGImportOverride({lap:Math.max(0,parseInt(G.lap,10)||0), coins:(window.MG?Math.max(0,parseInt(MG.coins,10)||0):0), bank:(window.MG?Math.max(0,parseInt(MG.bank,10)||0):0), at:Date.now(), byForceCloud:true}); }catch(e){}
        try{ if(typeof window.bgResetCloudGuard_==='function') window.bgResetCloudGuard_(Math.max(0,parseInt(G.lap,10)||0)); }catch(e){}
      }
      try{ if(typeof savePos==='function') savePos(G.userId, G.pos||0); }catch(e){}
      try{ if(typeof saveV3State_==='function') saveV3State_(); }catch(e){}
      try{ if(typeof saveBalance==='function') saveBalance(); }catch(e){}
      try{ if(typeof window.saveMG==='function') window.saveMG(); }catch(e){}
      // 刷新 UI
      try{ if(typeof buildBoard==='function') buildBoard(); }catch(e){}
      try{ if(typeof hlCell==='function') hlCell(G.pos||0); }catch(e){}
      try{ if(typeof charMove==='function') charMove(G.pos||0,true); }catch(e){}
      try{ if(typeof restoreBoardCharToken_==='function') restoreBoardCharToken_(); }catch(e){}
      try{ if(typeof updateDiceUI==='function') updateDiceUI(); }catch(e){}
      try{ if(typeof updateBar==='function') updateBar(); }catch(e){}
      try{ if(typeof updateBackpackBtn==='function') updateBackpackBtn(); }catch(e){}
      try{ if(typeof updateRewardBar_==='function') updateRewardBar_(); }catch(e){}
      try{ updateLapUI_(); updateMultUI_(); renderRewardPanel_(); renderWarmthBar_(); updateForumRemainderUI_(); }catch(e){}
      try{ if(typeof renderAll==='function') renderAll(); }catch(e){}
      try{ if(window.G){ G.__cloudChecked = true; G.__cloudHasRecord = true; G.__cloudStateMerged = true; G.__cloudMergedAt = Date.now(); G.__cloudMergeError=''; } }catch(e){}

      var _modeText2 = (typeof forceCloud!=='undefined' && forceCloud) ? '（強制以雲端為準，可調低）' : '（取較大值合併）';
      var msg = '已从云端拉取并套用完成 '+_modeText2+'。\n圈数：'+(G.lap||0)+'\n金币：'+(window.MG? (parseInt(MG.coins,10)||0) : '-')+' / 银行：'+(window.MG? (parseInt(MG.bank,10)||0):'-')+'\n位置：'+(G.pos||0);
      if(typeof window.showV3Alert_==='function') await window.showV3Alert_('✅ 云端拉取完成', msg.replace(/\n/g,'<br>'));
      else alert(msg);
    }catch(err){
      try{ if(typeof window.closeV3Alert_==='function') window.closeV3Alert_(); }catch(e){}
      try{ if(window.G){ G.__cloudStateMerged = true; G.__cloudMergeError = String((err&&err.message)||err); } }catch(e){}
      console.error(err);
      alert('从云端拉取失败：' + ((err&&err.message)||err));
    }
  };

  window.__installPortableSaveImport = function(){ return false; };

  // 兜底：任何路径进入主画面时都刷新 v3 UI（避免某些分支漏更新）
  var _origShowScreenV3 = window.showScreen;
  window.showScreen = function(id){
    var r = _origShowScreenV3 && _origShowScreenV3.apply(this, arguments);
    if(id === 'screen-main'){
      try{ updateLapUI_(); updateMultUI_(); renderRewardPanel_(); renderWarmthBar_(); updateForumRemainderUI_(); }catch(e){}
    }
    return r;
  };

  var _origManual = fffApplyManualToDice;
  fffApplyManualToDice = function(){
    var r = parseInt(document.getElementById('fff-manual-replies').value, 10) || 0;
    var c = parseInt(document.getElementById('fff-manual-citations').value, 10) || 0;
    var uid = parseInt(getLoginUid_(), 10);
    if(uid && (r || c)) logBoardActivityToGAS_(uid, '__manual__', r, c);
    _origManual();
  };
  window.fffApplyManualToDice = fffApplyManualToDice;

  document.addEventListener('DOMContentLoaded', function(){
    initForumDates_();
    var uidEl = document.getElementById('inp-uid');
    if(uidEl && !uidEl.value) uidEl.value = localStorage.getItem(BG_LOGIN_UID_KEY) || '';
    ['fff-date-start', 'fff-date-end'].forEach(function(id){
      var el = document.getElementById(id);
      if(el) el.addEventListener('change', function(){ el.dataset.userTouched = '1'; });
    });
    loadSpriteSheet_();
  });

})();

/* ===== board_game v3.3 — 金币/银行/商店/转盘/任务/排行 ===== */
(function(){
  'use strict';
  if(!window.G) window.G = {};
  if(!window.BOARD) window.BOARD = [];

  // 转盘基础奖：四项各 25%，每次必定命中其中一项。
  var WHEEL_COMMON_PRIZES = [
    {id:'seiso10',  label:'节操 +10',  kind:'seiso',   amount:10,  weight:25, icon:'📜'},
    {id:'seiso30',  label:'节操 +30',  kind:'seiso',   amount:30,  weight:25, icon:'📜'},
    {id:'feather10',label:'羽毛 +10',  kind:'feather', amount:10,  weight:25, icon:'🪶'},
    {id:'feather30',label:'羽毛 +30',  kind:'feather', amount:30,  weight:25, icon:'🪶'}
  ];
  // 稀有奖以“组”为单位独立追加判定：勋章组 10%、本地用户牌组 1%、返乡永久卷 0.01%。
  var WHEEL_MEDAL_PRIZES = [
    {id:'medalCurrent30d',  label:'30天本期勋章', kind:'medal', totalKey:'medalCurrent30d',  icon:'🏅'},
    {id:'medalTentacle30d', label:'30天触手勋章', kind:'medal', totalKey:'medalTentacle30d', icon:'🐙'},
    {id:'medalLetter30d',   label:'30天字母勋章', kind:'medal', totalKey:'medalLetter30d',   icon:'🔤'}
  ];
  var WHEEL_BADGE_PRIZES = [
    {id:'badgeCurrentLocal', label:'本期本地用户牌',       kind:'badge', totalKey:'badgeCurrentLocal', icon:'🪪'},
    {id:'badgeLegacyLocal',  label:'往期本地用户牌兑换卷', kind:'badge', totalKey:'badgeLegacyLocal',  icon:'🎫'}
  ];
  var WHEEL_PERMANENT_PRIZE = {
    id:'medalHomecomingPermanent', label:'往期返乡勋章永久兑换卷',
    kind:'permanent', totalKey:'medalHomecomingPermanent', icon:'🏆'
  };
  var EMPTY_REWARD_TOTALS = {
    seiso:0, feather:0,
    medalCurrent30d:0, medalTentacle30d:0, medalLetter30d:0,
    medalCurrentPermanent:0,
    badgeCurrentLocal:0, badgeLegacyLocal:0, medalHomecomingPermanent:0
  };


  function _mgJsonp(params, timeout){
    return new Promise(function(resolve, reject){
      var cb = 'mg_cb_' + Date.now() + '_' + Math.floor(Math.random()*9999);
      var tid = setTimeout(function(){ try{ delete window[cb]; }catch(e){} var sc=document.getElementById(cb+'_s'); if(sc) sc.remove(); reject(new Error('timeout')); }, timeout||12000);
      window[cb] = function(data){ clearTimeout(tid); try{ delete window[cb]; }catch(e){} var sc=document.getElementById(cb+'_s'); if(sc) sc.remove(); resolve(data); };
      var qs = Object.keys(params||{}).map(function(k){ return encodeURIComponent(k)+'='+encodeURIComponent(params[k]); }).join('&');
      var s = document.createElement('script');
      s.id = cb+'_s';
      s.src = (typeof GAS_URL!=='undefined'?GAS_URL:'') + '?' + qs + '&callback=' + cb + '&_t=' + Date.now();
      s.onerror = function(){ clearTimeout(tid); try{ delete window[cb]; }catch(e){} s.remove(); reject(new Error('load_fail')); };
      document.head.appendChild(s);
    });
  }
  async function fetchCloudRank_(){
    if(typeof GAS_URL==='undefined' || !GAS_URL) return [];
    try{
      var data = await _mgJsonp({action:'board_rank', limit:50}, 12000);
      var rows = (data && data.rows) ? data.rows : [];
      return rows.map(function(r){
        return { id:String(r.id||r.user_id||'').trim(), uid:String(r.forum_uid||r.uid||'').trim(), net:parseInt(r.net_worth||r.net||0,10)||0, at:r.updated_at||r.at||'', coins:parseInt(r.coins,10), bank:parseInt(r.bank,10) };
      }).filter(function(r){ return r.id && r.net>=0; }).sort(function(a,b){ return b.net-a.net; });
    }catch(e){ return []; }
  }
  async function fetchCloudCoinsBank_(){
    if(typeof GAS_URL==='undefined' || !GAS_URL || !window.G || !G.userId) return null;
    try{
      var data = await _mgJsonp({action:'board_rank', limit:200}, 12000);
      var rows = (data && data.rows) ? data.rows : [];
      var me = rows.find(function(r){ return String(r.id||r.user_id||'').trim() === String(G.userId).trim(); });
      if(!me) return null;
      var coins = parseInt(me.coins,10);
      var bank = parseInt(me.bank,10);
      return { coins: isNaN(coins)?null:coins, bank: isNaN(bank)?null:bank, net: parseInt(me.net_worth||me.net,10)||0, raw: me };
    }catch(e){ return null; }
  }
  async function fetchBoardStateFromCloud_(){
    try{
      if(typeof GAS_URL==='undefined' || !GAS_URL || !window.G || !G.userId) return null;
      var r = await _mgJsonp({action:'board_state', user_id:String(G.userId||''), id:String(G.userId||'')}, 12000);
      try{ if(window.G){ G.__cloudChecked = true; G.__cloudHasRecord = !!(r && r.ok && r.found); } }catch(e){}
      return r;
    }catch(e){
      try{ if(window.G){ G.__cloudChecked = false; } }catch(e2){}
      return null;
    }
  }
  function applyCloudBoardState_(data){
    try{
      if(!data || !data.ok) return false;
      try{ if(window.G){ G.__cloudChecked = true; G.__cloudHasRecord = !!data.found; } }catch(e){}
      if(!data.found || !data.row){
        try{ if(window.G){ G.__cloudStateMerged = true; G.__cloudMergedAt = Date.now(); G.__cloudNoRecord = true; } }catch(e){}
        return false;
      }
      var r = data.row; var ex = r.extra || {};
      // 只在本地沒有明確位置/進度時，或雲端有更新位置時補回
      var _cPos = (ex.pos != null && !isNaN(parseInt(ex.pos,10))) ? Math.max(0, Math.min((typeof BOARD!=='undefined'?BOARD.length-1:27), parseInt(ex.pos,10)||0)) : null;
      var _cLap = (r.lap!=null && !isNaN(parseInt(r.lap,10))) ? Math.max(0,parseInt(r.lap,10)||0) : null;
      var _lLap = Math.max(0, parseInt(G.lap,10)||0);
      var cloudLooksEmpty = ((_cPos==null?0:_cPos)===0 && (_cLap==null?0:_cLap)===0 && !ex.dice && !ex.backpack);
      var localHasProgress = ((G.pos||0)>0 || _lLap>0 || (G.rollCount||0)>0);
      if(_cPos != null){
        // 避免云端空/旧状态把本地进度覆盖成 0
        if(!(cloudLooksEmpty && localHasProgress)) G.pos = _cPos;
      }
      if(ex.frozen != null && !(cloudLooksEmpty && localHasProgress && (G.frozen||0)>0 && (parseInt(ex.frozen,10)||0)===0)){
        var _cf = Math.max(0, parseInt(ex.frozen,10)||0);
        var _cfMax = 1 + Math.floor(Math.max(0, parseInt(G.lap,10)||0) / 5);
        if(_cf >= 99 && G.forumTask) G.frozen = 99;
        else if(_cf > _cfMax && _cf < 99) G.frozen = _cfMax;
        else G.frozen = _cf;
      }
      if(ex.frozenAt != null) G.frozenAt = parseInt(ex.frozenAt,10)||0;
      if(ex.frozenForumBaseline && typeof ex.frozenForumBaseline==='object') G.frozenForumBaseline = ex.frozenForumBaseline;
      if(ex.dice && typeof ex.dice==='object' && !(cloudLooksEmpty && localHasProgress)) G.dice = Object.assign({}, G.dice, ex.dice);
      if(Array.isArray(ex.backpack) && ex.backpack.length) G.backpack = ex.backpack;
      if(ex.rewards && typeof ex.rewards==='object' && !(cloudLooksEmpty && localHasProgress)) G.rewards = Object.assign({seiso:0,feather:0}, ex.rewards);
      if(ex.forumRemainder && typeof ex.forumRemainder==='object'){
        G.forumRemainder = G.forumRemainder || {replies:0,citations:0};
        G.forumRemainder.replies = Math.max(parseInt(G.forumRemainder.replies,10)||0, parseInt(ex.forumRemainder.replies,10)||0);
        G.forumRemainder.citations = Math.max(parseInt(G.forumRemainder.citations,10)||0, parseInt(ex.forumRemainder.citations,10)||0);
      }
      if(ex.forumCreditedByDay && typeof ex.forumCreditedByDay==='object'){
        var _lcbd = (G.forumCreditedByDay && typeof G.forumCreditedByDay==='object') ? G.forumCreditedByDay : {};
        var _ccbd = ex.forumCreditedByDay;
        var _mcbd = Object.assign({}, _ccbd, _lcbd);
        // per-day merge: keep max counts so local unsynced updates are not lost
        Object.keys(_ccbd).forEach(function(day){
          var lv = _lcbd[day], cv = _ccbd[day];
          if(lv && typeof lv==='object' && cv && typeof cv==='object'){
            _mcbd[day] = Object.assign({}, cv, lv);
            ['replies','citations','r','c','reply','citation'].forEach(function(k){
              if(lv[k]!=null || cv[k]!=null) _mcbd[day][k] = Math.max(parseInt(lv[k],10)||0, parseInt(cv[k],10)||0);
            });
          }
        });
        G.forumCreditedByDay = _mcbd;
      }
      if(ex.rollCount!=null && !(cloudLooksEmpty && localHasProgress)) G.rollCount = Math.max(parseInt(G.rollCount,10)||0, parseInt(ex.rollCount,10)||0);
      if(ex.moveCount!=null && !(cloudLooksEmpty && localHasProgress)) G.moveCount = Math.max(parseInt(G.moveCount,10)||0, parseInt(ex.moveCount,10)||0);
      var cloudMedals = (ex.medals && typeof ex.medals==='object') ? ex.medals : ((r.medals && typeof r.medals==='object') ? r.medals : null);
      if(!cloudMedals && ex && typeof ex==='object' && ('permCurrent' in ex || 'legacyChances' in ex || 'tentacle30d' in ex)) cloudMedals = ex;
      if(cloudMedals){
        G.medals = G.medals || {permCurrent:false,legacyChances:0,letter30d:0,current30d:0,tentacle30d:0,log:[]};
        G.medals.permCurrent = !!(G.medals.permCurrent || cloudMedals.permCurrent);
        ['legacyChances','letter30d','current30d','tentacle30d'].forEach(function(k){ G.medals[k] = Math.max(parseInt(G.medals[k],10)||0, parseInt(cloudMedals[k],10)||0); });
        if(Array.isArray(cloudMedals.log) || Array.isArray(G.medals.log)){
          var _seen={}, _ml=[];
          (cloudMedals.log||[]).concat(G.medals.log||[]).forEach(function(it){
            if(!it) return;
            var _k=String(it.name||'')+'|'+String(it.at||'')+'|'+String(it.icon||'');
            if(_seen[_k]) return; _seen[_k]=1; _ml.push(it);
          });
          _ml.sort(function(a,b){ return String((b&&b.at)||'').localeCompare(String((a&&a.at)||'')); });
          G.medals.log=_ml.slice(0,80);
        }
      }
      if(Array.isArray(ex.boardLayout)){
        try{ if(typeof applyBoardLayoutData_==='function') applyBoardLayoutData_(ex.boardLayout); else if(typeof window.applyBoardLayoutData_==='function') window.applyBoardLayoutData_(ex.boardLayout); if(typeof saveBoardLayout_==='function') saveBoardLayout_(); }catch(e){}
      }
      if(ex.unlocked && typeof ex.unlocked==='object'){
        G._v3Unlocked = G._v3Unlocked || {};
        Object.keys(ex.unlocked).forEach(function(k){ if(ex.unlocked[k]) G._v3Unlocked[k] = true; });
      }
      var __impOv = (typeof getImportOverride_==='function') ? getImportOverride_() : null;
      if(__impOv && __impOv.lap != null){
        // 讀檔覆蓋鎖定中：尊重使用者手動讀檔（可調低），不被雲端舊圈數拉回
        G.lap = Math.max(0, parseInt(G.lap,10)||0);
      } else {
        if(r.lap!=null) G.lap = Math.max(G.lap||0, parseInt(r.lap,10)||0);
      }
      // 還原雲端 MG（成就領取/統計/金幣銀行等）—取較大值合併，避免覆蓋本地較新進度
      var __importLocked = !!(__impOv && __impOv.lap != null);
      var __cloudLapNum = (r.lap!=null && !isNaN(parseInt(r.lap,10))) ? Math.max(0,parseInt(r.lap,10)||0) : 0;
      var __cloudCoinsNum = (r.coins!=null && !isNaN(parseInt(r.coins,10))) ? Math.max(0,parseInt(r.coins,10)||0) : ((ex.mg&&ex.mg.coins!=null)?Math.max(0,parseInt(ex.mg.coins,10)||0):0);
      var __localLapBefore = _lLap;
      var __localCoinsBefore = window.MG ? (parseInt(MG.coins,10)||0) : 0;
      try{ if(window.G){ G.__cloudRemoteCoins = __cloudCoinsNum; G.__cloudRemoteLap = __cloudLapNum; } }catch(e){}
      var __coinLapMismatch = !__importLocked && __cloudLapNum >= 5 && __localLapBefore + 3 < __cloudLapNum
        && __localCoinsBefore > __cloudCoinsNum + 5000 && __localCoinsBefore > __cloudCoinsNum * 2;
      try{ if(ex.mg && typeof window.__mergeMGPortableData==='function') window.__mergeMGPortableData(ex.mg, {preferLocal: (__importLocked || __coinLapMismatch)}); }catch(e){}
      if(__coinLapMismatch && window.MG){
        try{
          MG.coins = __cloudCoinsNum;
          if(typeof window.saveMG==='function') window.saveMG();
          try{ renderBar(); }catch(e){}
          console.warn('[board_game] coin_lap_mismatch: local coins discarded in favor of cloud', __localCoinsBefore, '->', __cloudCoinsNum);
        }catch(e){}
      }
      try{
        if(__importLocked && window.MG){
          var forcedLap = Math.max(0, parseInt(G.lap,10)||0);
          MG.lastLap = forcedLap;
          MG.stats = MG.stats || {};
          MG.stats.laps = forcedLap;
          var ovCoins = (__impOv.coins!=null && !isNaN(parseInt(__impOv.coins,10))) ? Math.max(0,parseInt(__impOv.coins,10)) : Math.max(0,parseInt(MG.coins,10)||0);
          var ovBank  = (__impOv.bank!=null  && !isNaN(parseInt(__impOv.bank,10)))  ? Math.max(0,parseInt(__impOv.bank,10))  : Math.max(0,parseInt(MG.bank,10)||0);
          MG.coins = ovCoins;
          MG.bank = ovBank;
          if(typeof window.saveMG==='function') window.saveMG();
        }
      }catch(e){}
      // 兼容云端顶层 coins/bank（手动改表时常改顶层字段）
      try{
        if(window.MG && !(typeof __importLocked!=='undefined' && __importLocked)){
          var topCoins = (r.coins!=null && r.coins!=='') ? parseInt(r.coins,10) : NaN;
          var topBank  = (r.bank!=null  && r.bank!=='')  ? parseInt(r.bank,10)  : NaN;
          if(!isNaN(topCoins)) MG.coins = Math.max(parseInt(MG.coins,10)||0, topCoins);
          if(!isNaN(topBank))  MG.bank  = Math.max(parseInt(MG.bank,10)||0,  topBank);
          if(typeof window.saveMG==='function') window.saveMG();
        }
      }catch(e){}
      // 再从排行榜/进度表拉 coins/bank（手动改试算表常见）
      try{
        fetchCloudCoinsBank_().then(function(cb){
          if(!cb || !window.MG) return;
          var changed=false;
          if(cb.coins!=null && parseInt(cb.coins,10) > (parseInt(MG.coins,10)||0)){ MG.coins=parseInt(cb.coins,10); changed=true; }
          if(cb.bank!=null  && parseInt(cb.bank,10)  > (parseInt(MG.bank,10)||0)) { MG.bank=parseInt(cb.bank,10);  changed=true; }
          if(changed){ if(typeof window.saveMG==='function') window.saveMG(); try{ renderBar(); }catch(e){} try{ if(typeof updateBar==='function') updateBar(); }catch(e){} }
        }).catch(function(){});
      }catch(e){}
      try{ if(typeof savePos==='function') savePos(G.userId, G.pos||0); }catch(e){}
      try{ if(typeof sanitizeRuntimeState_==='function') sanitizeRuntimeState_('applyCloudBoardState_'); }catch(e){}
      try{ if(typeof saveV3State_==='function') saveV3State_(); }catch(e){}
      try{ if(typeof buildBoard==='function') buildBoard(); if(typeof charMove==='function') charMove(G.pos||0,true); if(typeof hlCell==='function') hlCell(G.pos||0); }catch(e){}
      try{ if(typeof updateDiceUI==='function') updateDiceUI(); if(typeof updateBar==='function') updateBar(); if(typeof updateBackpackBtn==='function') updateBackpackBtn(); if(typeof updateRewardBar_==='function') updateRewardBar_(); }catch(e){}
      if(G.frozen>0){ try{ if(typeof showFreezeOv==='function') showFreezeOv(); }catch(e){} }
      try{ if(window.G){ G.__cloudStateMerged = true; G.__cloudMergedAt = Date.now(); G.__cloudMergeError = ''; } }catch(e){}
      try{ var _gmsg=document.getElementById('bg-cloud-guard-msg'); if(_gmsg){ _gmsg.style.display='none'; _gmsg.textContent=''; } }catch(e){}
      return true;
    }catch(e){ try{ if(window.G){ G.__cloudStateMerged = false; G.__cloudMergeError = String(e&&e.message||e); G.__cloudMergeFailedAt = Date.now(); } }catch(e2){} console.warn('[board_game] applyCloudBoardState_ failed', e); return false; }
  }
  function saveMGToCloud_(reason){
    try{
      if(typeof saveBoardV3ToGAS_ === 'function') saveBoardV3ToGAS_();
      if(typeof GAS_URL==='undefined' || !GAS_URL || !window.G || !G.userId) return;
      var payload = {
        sheet:'大富翁玩家进度', save:'1', type:'rank_save',
        id:String(G.userId||''), forum_uid:String((typeof getLoginUid_==='function'?getLoginUid_():G.forumUid)||''),
        coins:String(parseInt(MG.coins,10)||0), bank:String(parseInt(MG.bank,10)||0), net_worth:String(netWorth()),
        reason:String(reason||'')
      };
      var qs = Object.keys(payload).map(function(k){ return encodeURIComponent(k)+'='+encodeURIComponent(payload[k]); }).join('&');
      (new Image()).src = GAS_URL + '?' + qs + '&_t=' + Date.now();
    }catch(e){}
  }
  var MG = {
    coins:0, bank:0, user:'', lastLap:0, lastSign:'', lastSpin:'', signStreak:0,
    tasks:{date:'',rolls:0,laps:0,spins:0,claimed:{}},
    achClaimed:{}, stats:{rolls:0,laps:0,spins:0,coinsEarned:0}, log:[],
    rewardTotals:Object.assign({}, EMPTY_REWARD_TOTALS),
    lastWheelResult:'', signCheck:{date:'', count:0},
    _spinning:false, _signing:false
  };

  function mgToday(){
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
  }
  function mgYesterday(){
    var d = new Date();
    d.setDate(d.getDate()-1);
    return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
  }
  function mgDateStr_(d){
    return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
  }
  function ensureRewardTotals_(){
    if(!MG.rewardTotals || typeof MG.rewardTotals !== 'object') MG.rewardTotals = {};
    Object.keys(EMPTY_REWARD_TOTALS).forEach(function(k){
      MG.rewardTotals[k] = Math.max(0, parseInt(MG.rewardTotals[k], 10) || 0);
    });
    return MG.rewardTotals;
  }
  function noteRewardTotal(key, n){
    if(!key) return;
    ensureRewardTotals_();
    MG.rewardTotals[key] = Math.max(0, (parseInt(MG.rewardTotals[key], 10) || 0) + (parseInt(n, 10) || 0));
    saveMG();
    try{
      if(typeof window.syncRewardTotalsToGAS_ === 'function') window.syncRewardTotalsToGAS_();
    }catch(e){}
  }
  function getRewardTotals(){
    return Object.assign({}, ensureRewardTotals_());
  }
  function mergeRewardTotals(o){
    ensureRewardTotals_();
    if(o && typeof o === 'object'){
      Object.keys(EMPTY_REWARD_TOTALS).forEach(function(k){
        var v = parseInt(o[k], 10) || 0;
        if(v > MG.rewardTotals[k]) MG.rewardTotals[k] = v;
      });
    }
    saveMG();
    return getRewardTotals();
  }
  function forumProfileContentUrl_(slug, page){
    var u = 'https://sstm.moe/profile/' + slug + '/content/';
    if(page > 1) u += 'page/' + page + '/';
    u += '?type=forums_topic_post&change_section=1';
    return u + '&_t=' + Date.now() + '_' + page;
  }
  /**
   * 读取 UID 的论坛回复列表，只统计：
   * 1) 本机日期当天；2) 版块文字包含「新手保护区」；3) 指定文章结构。
   * 资料页按时间倒序，若整页都已经早于今天且没有今天的回复，即可停止翻页。
   */
  async function countTodayNewbieReplies_(uid){
    var getSlug = window.fffGetUsername;
    var proxyGet = window.fffProxyGet;
    if(typeof getSlug !== 'function' || typeof proxyGet !== 'function'){
      throw new Error('论坛读取模块未载入');
    }
    var slug = await getSlug(String(uid));
    var today = mgToday();
    var seen = Object.create(null);
    var total = 0;
    for(var page = 1; page <= 8; page++){
      var html = await proxyGet(forumProfileContentUrl_(slug, page));
      var doc = new DOMParser().parseFromString(html, 'text/html');
      var items = doc.querySelectorAll('.ipsComment.ipsBox.ipsBox--child.ipsClearfix.ipsClear');
      if(!items.length) break;
      var pageHasToday = false, pageHasOlder = false;
      for(var i = 0; i < items.length; i++){
        var item = items[i];
        var timeEl = item.querySelector('.ipsComment_meta time[datetime]') || item.querySelector('time[datetime]');
        if(!timeEl) continue;
        var dt = new Date(timeEl.getAttribute('datetime'));
        if(isNaN(dt.getTime())) continue;
        var day = mgDateStr_(dt);
        if(day === today) pageHasToday = true;
        else if(day < today) pageHasOlder = true;
        if(day !== today) continue;
        var forumEl = item.querySelector('.ipsType_normal.ipsType_light.ipsType_blendLinks.ipsType_reset');
        if(!forumEl || forumEl.textContent.indexOf('新手保护区') < 0) continue;
        var key = item.getAttribute('data-rowID') || item.id || ('p' + page + '-' + i);
        if(!seen[key]){ seen[key] = 1; total++; }
      }
      if(total >= 5) break;
      if(!pageHasToday && pageHasOlder) break;
      if(!doc.querySelector('link[rel="next"], .ipsPagination_next a[rel="next"], .ipsPagination_next a')) break;
    }
    return total;
  }
  function mgKey(){ return 'boardGameMG_v33_' + (G.userId || MG.user || 'guest'); }
  function fmt(n){ n = +n || 0; return n.toLocaleString('zh-CN'); }
  function saveMG(){
    try{
      localStorage.setItem(mgKey(), JSON.stringify({
        coins:MG.coins, bank:MG.bank,
        lastSign:MG.lastSign, lastSpin:MG.lastSpin, signStreak:MG.signStreak,
        tasks:MG.tasks, achClaimed:MG.achClaimed,
        stats:MG.stats, lastLap:MG.lastLap,
        rewardTotals:ensureRewardTotals_(),
        lastWheelResult:MG.lastWheelResult || '',
        signCheck:MG.signCheck || {date:'', count:0}
      }));
    }catch(e){}
  }
  function loadMG(){
    var raw = null;
    try{ raw = localStorage.getItem(mgKey()); }catch(e){}
    if(!raw){
      MG.coins = 1200; MG.bank = 0;
      MG.lastSign = ''; MG.lastSpin = ''; MG.signStreak = 0;
      MG.tasks = {date:'',rolls:0,laps:0,spins:0,claimed:{}};
      MG.achClaimed = {};
      MG.stats = {rolls:0,laps:0,spins:0,coinsEarned:0,chanceHits:0,fateHits:0,rewardHits:0};
      MG.lastLap = G.lap || 0;
      MG.rewardTotals = Object.assign({}, EMPTY_REWARD_TOTALS);
      MG.lastWheelResult = '';
      MG.signCheck = {date:'', count:0};
      saveMG();
      return;
    }
    try{
      var o = JSON.parse(raw) || {};
      MG.coins = parseInt(o.coins,10) || 0;
      MG.bank = parseInt(o.bank,10) || 0;
      MG.lastSign = o.lastSign || '';
      MG.lastSpin = o.lastSpin || '';
      MG.signStreak = parseInt(o.signStreak,10) || 0;
      MG.tasks = o.tasks || {date:'',rolls:0,laps:0,spins:0,claimed:{}};
      if(!MG.tasks.claimed) MG.tasks.claimed = {};
      MG.achClaimed = o.achClaimed || {};
      MG.stats = Object.assign({rolls:0,laps:0,spins:0,coinsEarned:0,chanceHits:0,fateHits:0,rewardHits:0}, o.stats || {});
      var _savedLap = (typeof o.lastLap === 'number') ? o.lastLap : 0;
      MG.lastLap = Math.max(Math.max(0, parseInt(_savedLap,10)||0), Math.max(0, parseInt(G.lap,10)||0));
      MG.rewardTotals = Object.assign({}, EMPTY_REWARD_TOTALS, (o.rewardTotals && typeof o.rewardTotals === 'object') ? o.rewardTotals : {});
      MG.lastWheelResult = o.lastWheelResult || '';
    MG.ui = (o.ui && typeof o.ui === 'object') ? o.ui : (MG.ui || {achCollapsed:{}});
      MG.signCheck = (o.signCheck && typeof o.signCheck === 'object') ? o.signCheck : {date:'', count:0};
      ensureRewardTotals_();
      // 兼容旧存档：已拥有永久本期勋章、但旧存档没有该奖励总数时补记为 1。
      if(G.medals && G.medals.permCurrent && MG.rewardTotals.medalCurrentPermanent < 1){
        MG.rewardTotals.medalCurrentPermanent = 1;
        try{ saveMG(); }catch(e){}
      }
    }catch(e){}
  }
  function ensureDaily(){
    var t = mgToday();
    if(MG.tasks.date !== t){
      MG.tasks = {date:t, rolls:0, laps:0, spins:0, claimed:{}};
      saveMG();
    }
  }
  function netWorth(){ return MG.coins + MG.bank; }
  function addCoins(n, reason){
    n = +n || 0; if(!n) return;
    MG.coins += n;
    if(n > 0) MG.stats.coinsEarned += n;
    saveMG(); renderBar();
    if(typeof setMsg === 'function' && reason) setMsg('金币 ' + (n>0?'+':'') + fmt(n) + ' · ' + reason);
  }
  function spendCoins(n){
    n = +n || 0;
    if(MG.coins < n) return false;
    MG.coins -= n; saveMG(); renderBar(); return true;
  }

  function renderBar(){
    var cc = document.getElementById('p-coins');
    if(cc) cc.textContent = '💰 ' + fmt(MG.coins);
    var cn = document.getElementById('p-net');
    if(cn) cn.textContent = '🏦 ' + fmt(MG.bank);
  }
  function renderAll(){ renderBar(); }

  function getImportOverride_(){
    try{
      if(!G.userId) return null;
      var o = JSON.parse(localStorage.getItem('bgame_import_override_' + G.userId) || 'null');
      if(!o || typeof o!=='object') return null;
      // 30天内有效；用户再次手动拉云端可清除
      if((Date.now() - (parseInt(o.at,10)||0)) > 30*24*60*60*1000) return null;
      return o;
    }catch(e){ return null; }
  }
  function setImportOverride_(obj){
    try{
      if(!G.userId) return;
      localStorage.setItem('bgame_import_override_' + G.userId, JSON.stringify(Object.assign({at:Date.now()}, obj||{})));
    }catch(e){}
  }
  function clearImportOverride_(){
    try{ if(G.userId) localStorage.removeItem('bgame_import_override_' + G.userId); }catch(e){}
  }
  window.__setBGImportOverride = setImportOverride_;
  window.__clearBGImportOverride = clearImportOverride_;
  window.__getBGImportOverride = getImportOverride_;

  function initForUser(){
    if(G.userId === MG.user) return;
    MG.user = G.userId || '';
    loadMG(); ensureDaily();
    var _gl = Math.max(0, parseInt(G.lap,10)||0);
    var _ml = Math.max(0, parseInt(MG.lastLap,10)||0);
    var ov = getImportOverride_();
    if(ov && ov.lap != null){
      var forcedLap = Math.max(0, parseInt(ov.lap,10)||0);
      // 若玩家已自然推进超过覆蓋值，解除鎖定
      if(Math.max(_gl,_ml) > forcedLap && _gl > forcedLap){
        clearImportOverride_(); ov = null;
      }
    }
    if(ov && ov.lap != null){
      // 用户刚做过“读档覆盖”（可能故意调低），以本地/覆盖值为准，避免被旧 MG/云端拉回
      var forcedLap = Math.max(0, parseInt(ov.lap,10)||0);
      G.lap = forcedLap;
      MG.lastLap = forcedLap;
      if(MG.stats) MG.stats.laps = forcedLap;
    } else {
      var _lapMax = Math.max(_gl, _ml);
      MG.lastLap = _lapMax;
      if((parseInt(G.lap,10)||0) < _lapMax){ G.lap = _lapMax; try{ if(typeof saveV3State_==='function') saveV3State_(); }catch(e){} }
    }
    MG._spinning = false;
    MG._signing = false;
    renderAll();
  }
  function onMainShown(){
    initForUser(); renderAll();
    try{ if(typeof applyLowFx_==='function') applyLowFx_(); }catch(e){}
    try{ if(typeof bgUpdateFullscreenTip_==='function') bgUpdateFullscreenTip_(); }catch(e){}
    try{ sanitizeRuntimeState_('main'); }catch(e){}
    // 回到主界面时重新同步一次中央图标和圈数背景。
    if(typeof updateAvatarByCell_ === 'function') updateAvatarByCell_();
    if(typeof updateLapBackground_ === 'function') updateLapBackground_();
  }

  function lapEvent(oldL, newL){
    if(newL <= oldL) return;
    var delta = newL - oldL;
    for(var i=0;i<delta;i++) addCoins(200, '圈数工资');
    ensureDaily(); MG.tasks.laps += delta; saveMG(); renderAll();
  }

  // ---------- 面板 ----------
  function openPanel(name){
    var ov = document.getElementById('mg-panel-overlay');
    var ttl = document.getElementById('mg-panel-title');
    var bd = document.getElementById('mg-panel-body');
    if(!ov || !ttl || !bd) return;
    ttl.textContent = ({bank:'🏦 银行', shop:'🏪 商店', wheel:'🎡 幸运转盘', task:'📋 任务与成就', rank:'🏆 富豪榜', sign:'📅 每日签到', help:'❓ 玩法说明'})[name] || name;
    bd.innerHTML = renderPanel(name);
    ov.classList.add('open');
  }
  function closePanel(){
    var ov = document.getElementById('mg-panel-overlay');
    if(ov) ov.classList.remove('open');
  }
  function renderPanel(name){
    if(name === 'bank'){
      ensureDaily();
      return '<div class="mg-card"><div class="mg-row"><span>钱包</span><span class="mg-gold">💰 ' + fmt(MG.coins) + '</span></div>' +
        '<div class="mg-row"><span>银行存款</span><span class="mg-gold">🏦 ' + fmt(MG.bank) + '</span></div>' +
        '<div class="mg-muted">银行只用于存放金币，存取自由，没有利息。银行里的钱也算净资产。</div></div>' +
        '<div class="mg-card"><div class="mg-row"><input id="mg-bank-amt" class="mg-input" type="number" min="0" placeholder="输入金额"></div>' +
        '<div class="mg-grid"><button class="mg-btn" onclick="MG.bankAction(\'deposit\')">存入</button>' +
        '<button class="mg-btn" onclick="MG.bankAction(\'withdraw\')">取出</button>' +
        '<button class="mg-btn" onclick="MG.bankAction(\'depositAll\')">全部存入</button>' +
        '<button class="mg-btn" onclick="MG.bankAction(\'withdrawAll\')">全部取出</button></div></div>';
    }
    if(name === 'shop'){
      var items = [
        {id:'warmth',icon:'🧣',name:'保暖符',price:300,desc:'冻结时减少 1 回合'},
        {id:'peace',icon:'🛡',name:'平安符',price:400,desc:'退后惩罚时可抵消'},
        {id:'d6',icon:'🎲',name:'d6 ×1',price:200,desc:'增加 1 个六面骰'},
        {id:'d8',icon:'🎲',name:'d8 ×1',price:320,desc:'增加 1 个八面骰'},
        {id:'d10',icon:'🎲',name:'d10 ×1',price:480,desc:'增加 1 个十面骰'},
        {id:'d12',icon:'🎲',name:'d12 ×1',price:650,desc:'增加 1 个十二面骰'}
      ];
      var h = '<div class="mg-card"><div class="mg-row"><span>钱包</span><span class="mg-gold">💰 ' + fmt(MG.coins) + '</span></div></div><div class="mg-grid">';
      for(var i=0;i<items.length;i++){
        var it = items[i];
        h += '<div class="mg-shop-item"><div class="n">' + it.icon + ' ' + it.name + '</div>' +
          '<div class="p">' + fmt(it.price) + ' 金币</div>' +
          '<div class="mg-muted" style="margin-bottom:6px">' + it.desc + '</div>' +
          '<button class="mg-btn small" onclick="MG.buyShop(\'' + it.id + '\',' + it.price + ')">购买</button></div>';
      }
      return h + '</div>';
    }
    if(name === 'wheel'){
      ensureDaily();
      var free = MG.lastSpin !== mgToday();
      var commonRows = WHEEL_COMMON_PRIZES.map(function(p){
        return '<div class="mg-row"><span>' + p.icon + ' ' + p.label + '</span><span class="mg-gold">25%</span></div>';
      }).join('');
      var lastRow = MG.lastWheelResult ?
        '<div class="mg-card"><div class="mg-row" style="align-items:flex-start"><span>上次结果</span><span class="mg-gold" style="text-align:right;white-space:normal;line-height:1.4">' + MG.lastWheelResult + '</span></div></div>' : '';
      return '<div class="mg-card"><div class="mg-row"><span>钱包</span><span class="mg-gold">💰 ' + fmt(MG.coins) + '</span></div>' +
        '<div class="mg-row"><span>节操 / 羽毛上限</span><span>' + (G.rewards.seiso||0) + ' / 5000 · ' + (G.rewards.feather||0) + ' / 2000</span></div>' +
        '<div class="mg-muted">节操或羽毛达到上限后，抽到的基础奖励会转为 30 天勋章；棋盘上的节操/羽毛奖励达到上限后折算为金币。</div></div>' +
        '<div class="mg-card" style="text-align:center"><div class="mg-wheel" id="mg-wheel">🎡</div>' +
        '<div class="mg-muted">每天 1 次免费（需当日新手保护区回复满 5 次），付费可继续转。可选 1/5/10 次或全部金币。</div>' +
        '<div style="display:flex;gap:8px;justify-content:center;margin-top:10px;flex-wrap:wrap">' +
        '<button class="mg-btn gold" ' + (free?'':'disabled') + ' onclick="MG.spinWheel(\'free\')">' + (free?'免费转1次（需当日新手区回复5次）':'今日免费已用完') + '</button>' +
        '<button class="mg-btn" onclick="MG.spinWheel(\'paid1\')">付费转1次(300)</button>' +
        '<button class="mg-btn" onclick="MG.spinWheel(\'paid5\')">转5次(1500)</button>' +
        '<button class="mg-btn" onclick="MG.spinWheel(\'paid10\')">转10次(3000)</button>' +
        '<button class="mg-btn" onclick="MG.spinWheel(\'all\')">全部金币拿去转</button></div></div>' +
        '<div class="mg-card"><div class="mg-row"><span>今日免费次数</span><span class="mg-tag">' + (free?'可用':'已用完') + '</span></div></div>' +
        lastRow +
        '<div class="mg-card"><div style="font-weight:800;color:#FFD93D;margin-bottom:5px">基础奖励（每次必得其一）</div>' + commonRows +
        '<div class="mg-muted">若本次奖励会让节操超过 5000 或羽毛超过 2000，则整份奖励转为 30 天勋章。</div></div>' +
        '<div class="mg-card"><div style="font-weight:800;color:#FFD93D;margin-bottom:5px">额外奖励（独立判定，可叠加）</div>' +
        '<div class="mg-row"><span>30天勋章组</span><span class="mg-tag">10%</span></div>' +
        '<div class="mg-muted">30天本期勋章 / 30天触手勋章 / 30天字母勋章，随机 1 个。已有本期永久勋章后，30天本期勋章会替换为触手或字母勋章。</div>' +
        '<div class="mg-row"><span>本地用户牌组</span><span class="mg-tag">1%</span></div>' +
        '<div class="mg-muted">本期本地用户牌 / 往期本地用户牌兑换卷，随机 1 个。</div>' +
        '<div class="mg-row"><span>往期返乡勋章永久兑换卷</span><span class="mg-tag">0.01%</span></div></div>' +
        '<div class="mg-muted">节操、羽毛和勋章等奖励总数会显示在背包，并写入本地存档与云端存档。</div>';
    }
    if(name === 'task'){
      ensureDaily();
      var d = MG.tasks;
      function bar(c,m){
        var pc = Math.min(100, Math.round(c/m*100));
        return '<div class="mg-progress"><i style="width:' + pc + '%"></i></div><div class="mg-muted">' + c + '/' + m + '</div>';
      }
      var h3 = '<div class="mg-card"><div style="font-weight:800;margin-bottom:6px">📅 每日任务（' + d.date + '）</div>' +
        '<div class="mg-row"><span>投掷 5 次</span><span>' + (d.rolls>=5?'<span class="mg-gold">完成</span>':d.rolls) + '</span></div>' + bar(d.rolls,5) +
        '<div style="text-align:right"><button class="mg-btn small" ' + (d.rolls>=5&&!d.claimed.r5?'':'disabled') + ' onclick="MG.claimTask(\'r5\',300,\'d6\')">领取 300 金币 + d6</button></div>' +
        '<div class="mg-row"><span>完成 1 圈</span><span>' + (d.laps>=1?'<span class="mg-gold">完成</span>':d.laps) + '</span></div>' + bar(d.laps,1) +
        '<div style="text-align:right"><button class="mg-btn small" ' + (d.laps>=1&&!d.claimed.l1?'':'disabled') + ' onclick="MG.claimTask(\'l1\',0,\'warmth\')">领取 保暖符 ×1</button></div>' +
        '<div class="mg-row"><span>转盘 1 次</span><span>' + (d.spins>=1?'<span class="mg-gold">完成</span>':d.spins) + '</span></div>' + bar(d.spins,1) +
        '<div style="text-align:right"><button class="mg-btn small" ' + (d.spins>=1&&!d.claimed.s1?'':'disabled') + ' onclick="MG.claimTask(\'s1\',200,\'d6\')">领取 200 金币 + d6</button></div>' +
        '</div>' +
        '<div class="mg-muted" style="padding:0 4px">成就已移至独立「🏅 成就」按钮查看。</div>';
      return h3;
    }
    if(name === 'ach'){
      function achCat(id, title, items){
        MG.ui = MG.ui || {achCollapsed:{}};
        MG.ui.achCollapsed = MG.ui.achCollapsed || {};
        var collapsed = !!MG.ui.achCollapsed[id];
        var done = 0; items.forEach(function(it){ if(MG.achClaimed[it.key]) done++; });
        var h = '<div class="mg-card">';
        h += '<div class="mg-row" style="cursor:pointer;user-select:none" onclick="MG.toggleAchCat(\''+id+'\')">';
        h += '<span style="font-weight:800;color:#FFD93D">' + (collapsed?'▶ ':'▼ ') + title + '</span>';
        h += '<span class="mg-tag">' + done + ' / ' + items.length + '</span></div>';
        if(!collapsed){
          items.forEach(function(it){
            var claimed = !!MG.achClaimed[it.key];
            var ok = !!it.ok();
            var parts = [];
            if(it.rewardCoins) parts.push(fmt(it.rewardCoins)+' 金币');
            if(it.rewardMedal) parts.push(it.rewardMedalLabel);
            if(it.rewardDice) parts.push('d'+it.rewardDice.t+' x'+it.rewardDice.n);
            if(it.rewardItem) parts.push(it.rewardItem.label + ' x' + (it.rewardItem.n||1));
            var rewardText = parts.length ? ('领取 ' + parts.join(' + ')) : '领取奖励';
            h += '<div style="padding:8px 0;border-top:1px solid rgba(255,255,255,.08)">';
            h += '<div class="mg-row"><span>' + it.name + '</span><span style="opacity:.85">' + it.progress() + '</span></div>';
            h += '<div class="mg-muted" style="margin:4px 0 6px">' + it.desc + '</div>';
            h += '<div style="text-align:right"><button class="mg-btn small" ' + ((ok && !claimed)?'':'disabled') + ' onclick="MG.claimAch(\''+it.key+'\')">' + (claimed?'已领取':rewardText) + '</button></div>';
            h += '</div>';
          });
        }
        h += '</div>';
        return h;
      }
      var coinsEarned = MG.stats.coinsEarned||0;
      var laps = MG.lastLap||0;
      var spinsCount = MG.stats.spins||0;
      var rolls = MG.stats.rolls||0;
      var signs = MG.stats.signs||0;
      var streak = MG.signStreak||0;
      var totalSeiso = (window.G && G.rewards && G.rewards.seiso) ? G.rewards.seiso : 0;
      var totalFeather = (window.G && G.rewards && G.rewards.feather) ? G.rewards.feather : 0;
      var rt = (typeof getRewardTotals === 'function') ? getRewardTotals() : {};
      var h3 = '';
      h3 += achCat('wealth','💰 财富成就',[
        {key:'a1', name:'小有积蓄', desc:'累计获得 5,000 金币', rewardCoins:200, ok:function(){return coinsEarned>=5000;}, progress:function(){return fmt(coinsEarned)+' / 5,000';}},
        {key:'a2', name:'财富成长', desc:'累计获得 20,000 金币', rewardCoins:500, ok:function(){return coinsEarned>=20000;}, progress:function(){return fmt(coinsEarned)+' / 20,000';}},
        {key:'wealth_50k', name:'万元俱乐部', desc:'累计获得 50,000 金币', rewardCoins:800, rewardMedal:'medalLetter30d', rewardMedalLabel:'30天字母勋章 x1', ok:function(){return coinsEarned>=50000;}, progress:function(){return fmt(coinsEarned)+' / 50,000';}},
        {key:'wealth_100k', name:'富豪之路', desc:'累计获得 100,000 金币', rewardCoins:1200, rewardMedal:'medalTentacle30d', rewardMedalLabel:'30天触手勋章 x1', ok:function(){return coinsEarned>=100000;}, progress:function(){return fmt(coinsEarned)+' / 100,000';}}
      ]);
      h3 += achCat('lap','🏁 圈数成就',[
        {key:'a3', name:'初入赛道', desc:'完成 10 圈', rewardCoins:300, ok:function(){return laps>=10;}, progress:function(){return laps+' / 10 圈';}},
        {key:'lap_30', name:'稳定推进', desc:'完成 30 圈', rewardCoins:600, rewardMedal:'medalLetter30d', rewardMedalLabel:'30天字母勋章 x1', ok:function(){return laps>=30;}, progress:function(){return laps+' / 30 圈';}},
        {key:'lap_60', name:'环岛大师', desc:'完成 60 圈', rewardCoins:1000, rewardMedal:'medalTentacle30d', rewardMedalLabel:'30天触手勋章 x1', ok:function(){return laps>=60;}, progress:function(){return laps+' / 60 圈';}}
      ]);
      h3 += achCat('roll','🎲 掷骰成就',[
        {key:'roll_100', name:'骰子常客', desc:'累计掷骰 100 次', rewardCoins:200, ok:function(){return rolls>=100;}, progress:function(){return rolls+' / 100 次';}},
        {key:'roll_300', name:'命运旅人', desc:'累计掷骰 300 次', rewardCoins:400, rewardMedal:'medalLetter30d', rewardMedalLabel:'30天字母勋章 x1', ok:function(){return rolls>=300;}, progress:function(){return rolls+' / 300 次';}},
        {key:'roll_1000', name:'永恒旅途', desc:'累计掷骰 1000 次', rewardCoins:800, rewardMedal:'medalTentacle30d', rewardMedalLabel:'30天触手勋章 x1', ok:function(){return rolls>=1000;}, progress:function(){return rolls+' / 1000 次';}}
      ]);
      h3 += achCat('spin','🎡 转盘成就',[
        {key:'spin_20', name:'转盘熟手', desc:'累计转盘 20 次', rewardCoins:200, ok:function(){return spinsCount>=20;}, progress:function(){return spinsCount+' / 20 次';}},
        {key:'spin_50', name:'转盘收藏家', desc:'累计转盘 50 次', rewardCoins:400, rewardMedal:'medalLetter30d', rewardMedalLabel:'30天字母勋章 x1', ok:function(){return spinsCount>=50;}, progress:function(){return spinsCount+' / 50 次';}},
        {key:'spin_200', name:'转盘狂热', desc:'累计转盘 200 次', rewardCoins:800, rewardMedal:'medalTentacle30d', rewardMedalLabel:'30天触手勋章 x1', ok:function(){return spinsCount>=200;}, progress:function(){return spinsCount+' / 200 次';}}
      ]);
      h3 += achCat('sign','📅 签到成就',[
        {key:'sign_7', name:'连续签到 7 天', desc:'连续签到达到 7 天（或累计签到达7天）', rewardCoins:200, ok:function(){return streak>=7 || signs>=7;}, progress:function(){return '连续 '+streak+' 天 / 累计 '+signs+' 天';}},
        {key:'sign_14', name:'连续签到 14 天', desc:'连续签到达到 14 天（或累计签到达14天）', rewardCoins:350, ok:function(){return streak>=14 || signs>=14;}, progress:function(){return '连续 '+streak+' 天 / 累计 '+signs+' 天';}},
        {key:'sign_30', name:'月度签到者', desc:'累计签到 30 天', rewardCoins:500, rewardMedal:'medalLetter30d', rewardMedalLabel:'30天字母勋章 x1', ok:function(){return signs>=30;}, progress:function(){return signs+' / 30 天';}}
      ]);
      h3 += achCat('collect','🎁 收集成就',[
        {key:'seiso_100', name:'节操入门', desc:'累计获得节操 100', rewardCoins:100, ok:function(){return totalSeiso>=100;}, progress:function(){return totalSeiso+' / 100';}},
        {key:'seiso_300', name:'节操小富', desc:'累计获得节操 300', rewardCoins:150, ok:function(){return totalSeiso>=300;}, progress:function(){return totalSeiso+' / 300';}},
        {key:'seiso_500', name:'节操收藏家', desc:'累计获得节操 500', rewardCoins:200, ok:function(){return totalSeiso>=500;}, progress:function(){return totalSeiso+' / 500';}},
        {key:'seiso_1000', name:'节操大户', desc:'累计获得节操 1000', rewardCoins:300, rewardMedal:'medalLetter30d', rewardMedalLabel:'30天字母勋章 x1', ok:function(){return totalSeiso>=1000;}, progress:function(){return totalSeiso+' / 1000';}},
        {key:'seiso_2000', name:'节操富翁', desc:'累计获得节操 2000', rewardCoins:500, rewardMedal:'medalTentacle30d', rewardMedalLabel:'30天触手勋章 x1', ok:function(){return totalSeiso>=2000;}, progress:function(){return totalSeiso+' / 2000';}},
        {key:'seiso_5000', name:'节操传说', desc:'累计获得节操 5000', rewardCoins:800, rewardMedal:'medalTentacle30d', rewardMedalLabel:'30天触手勋章 x1', ok:function(){return totalSeiso>=5000;}, progress:function(){return totalSeiso+' / 5000';}},
        {key:'feather_100', name:'羽毛入门', desc:'累计获得羽毛 100', rewardCoins:100, ok:function(){return totalFeather>=100;}, progress:function(){return totalFeather+' / 100';}},
        {key:'feather_300', name:'羽毛小富', desc:'累计获得羽毛 300', rewardCoins:150, ok:function(){return totalFeather>=300;}, progress:function(){return totalFeather+' / 300';}},
        {key:'feather_500', name:'羽毛收藏家', desc:'累计获得羽毛 500', rewardCoins:200, ok:function(){return totalFeather>=500;}, progress:function(){return totalFeather+' / 500';}},
        {key:'feather_1000', name:'羽毛大户', desc:'累计获得羽毛 1000', rewardCoins:300, rewardMedal:'medalLetter30d', rewardMedalLabel:'30天字母勋章 x1', ok:function(){return totalFeather>=1000;}, progress:function(){return totalFeather+' / 1000';}},
        {key:'feather_2000', name:'羽毛传说', desc:'累计获得羽毛 2000', rewardCoins:500, rewardMedal:'medalTentacle30d', rewardMedalLabel:'30天触手勋章 x1', ok:function(){return totalFeather>=2000;}, progress:function(){return totalFeather+' / 2000';}},
        {key:'medal_5', name:'勋章收藏家', desc:'获得任意勋章/牌组 5 次（含历史统计）', rewardCoins:400, rewardMedal:'medalLetter30d', rewardMedalLabel:'30天字母勋章 x1', ok:function(){return ((rt.medalCurrent30d||0)+(rt.medalTentacle30d||0)+(rt.medalLetter30d||0)+(rt.badgeCurrentLocal||0)+(rt.badgeLegacyLocal||0)+(rt.medalHomecomingPermanent||0))>=5;}, progress:function(){return ((rt.medalCurrent30d||0)+(rt.medalTentacle30d||0)+(rt.medalLetter30d||0)+(rt.badgeCurrentLocal||0)+(rt.badgeLegacyLocal||0)+(rt.medalHomecomingPermanent||0))+' / 5';}},
        {key:'medal_20', name:'勋章大师', desc:'获得任意勋章/牌组 20 次（含历史统计）', rewardCoins:800, rewardMedal:'medalTentacle30d', rewardMedalLabel:'30天触手勋章 x1', ok:function(){return ((rt.medalCurrent30d||0)+(rt.medalTentacle30d||0)+(rt.medalLetter30d||0)+(rt.badgeCurrentLocal||0)+(rt.badgeLegacyLocal||0)+(rt.medalHomecomingPermanent||0))>=20;}, progress:function(){return ((rt.medalCurrent30d||0)+(rt.medalTentacle30d||0)+(rt.medalLetter30d||0)+(rt.badgeCurrentLocal||0)+(rt.badgeLegacyLocal||0)+(rt.medalHomecomingPermanent||0))+' / 20';}}
      ]);
      var moveCount = (G.moveCount||0);
      var bank = (MG.bank||0);
      var cash = (MG.coins||0);
      var diceTotal = ((G.dice&&G.dice[4])||0)+((G.dice&&G.dice[6])||0)+((G.dice&&G.dice[8])||0)+((G.dice&&G.dice[10])||0)+((G.dice&&G.dice[12])||0);
      h3 += achCat('explore','🧭 探索成就',[
        {key:'move_30', name:'小小脚印', desc:'累计移动 30 步', rewardDice:{t:4,n:2}, ok:function(){return moveCount>=30;}, progress:function(){return moveCount+' / 30 步';}},
        {key:'move_100', name:'地图熟客', desc:'累计移动 100 步', rewardDice:{t:6,n:2}, ok:function(){return moveCount>=100;}, progress:function(){return moveCount+' / 100 步';}},
        {key:'move_300', name:'长途旅者', desc:'累计移动 300 步', rewardDice:{t:8,n:2}, ok:function(){return moveCount>=300;}, progress:function(){return moveCount+' / 300 步';}}
      ]);
      h3 += achCat('bank','🏦 存款成就',[
        {key:'bank_2000', name:'储蓄起步', desc:'银行存款达到 2,000', rewardItem:{type:'warmth',n:1,label:'保暖符'}, ok:function(){return bank>=2000;}, progress:function(){return fmt(bank)+' / 2,000';}},
        {key:'bank_10000', name:'稳健理财', desc:'银行存款达到 10,000', rewardItem:{type:'peace',n:1,label:'平安符'}, ok:function(){return bank>=10000;}, progress:function(){return fmt(bank)+' / 10,000';}},
        {key:'bank_30000', name:'金库主人', desc:'银行存款达到 30,000', rewardDice:{t:10,n:1}, rewardItem:{type:'warmth',n:1,label:'保暖符'}, ok:function(){return bank>=30000;}, progress:function(){return fmt(bank)+' / 30,000';}}
      ]);
      h3 += achCat('cash','🪙 持币成就',[
        {key:'cash_2000', name:'钱包鼓鼓', desc:'当前钱包金币达到 2,000', rewardDice:{t:4,n:3}, ok:function(){return cash>=2000;}, progress:function(){return fmt(cash)+' / 2,000';}},
        {key:'cash_8000', name:'手头宽裕', desc:'当前钱包金币达到 8,000', rewardDice:{t:6,n:3}, ok:function(){return cash>=8000;}, progress:function(){return fmt(cash)+' / 8,000';}},
        {key:'cash_20000', name:'现金大亨', desc:'当前钱包金币达到 20,000', rewardDice:{t:12,n:1}, ok:function(){return cash>=20000;}, progress:function(){return fmt(cash)+' / 20,000';}}
      ]);
      h3 += achCat('dicebag','🎲 骰子收藏成就',[
        {key:'dicebag_10', name:'骰子新手包', desc:'当前持有骰子总数达到 10', rewardItem:{type:'warmth',n:1,label:'保暖符'}, ok:function(){return diceTotal>=10;}, progress:function(){return diceTotal+' / 10';}},
        {key:'dicebag_30', name:'骰子补给包', desc:'当前持有骰子总数达到 30', rewardItem:{type:'peace',n:1,label:'平安符'}, ok:function(){return diceTotal>=30;}, progress:function(){return diceTotal+' / 30';}},
        {key:'dicebag_60', name:'骰子仓库', desc:'当前持有骰子总数达到 60', rewardDice:{t:10,n:2}, ok:function(){return diceTotal>=60;}, progress:function(){return diceTotal+' / 60';}}
      ]);
      h3 += achCat('combo','🌈 综合成就',[
        {key:'combo_10', name:'初级冒险家', desc:'完成 10 圈 且 累计掷骰 50 次', rewardDice:{t:6,n:1}, ok:function(){return laps>=10 && rolls>=50;}, progress:function(){return laps+'圈/'+rolls+'掷';}},
        {key:'combo_30', name:'资深冒险家', desc:'完成 30 圈 且 累计掷骰 150 次', rewardItem:{type:'peace',n:1,label:'平安符'}, rewardDice:{t:8,n:1}, ok:function(){return laps>=30 && rolls>=150;}, progress:function(){return laps+'圈/'+rolls+'掷';}},
        {key:'combo_60', name:'传奇冒险家', desc:'完成 60 圈 且 累计掷骰 300 次', rewardDice:{t:12,n:2}, rewardItem:{type:'warmth',n:1,label:'保暖符'}, ok:function(){return laps>=60 && rolls>=300;}, progress:function(){return laps+'圈/'+rolls+'掷';}}
      ]);
      var chanceHits = (MG.stats.chanceHits||0);
      var fateHits = (MG.stats.fateHits||0);
      var rewardHits = (MG.stats.rewardHits||0);
      h3 += achCat('cellhits','🎯 格子觸發成就',[
        {key:'chance_10', name:'機會常客 I', desc:'累計觸發機會格 10 次', rewardDice:{t:4,n:2}, ok:function(){return chanceHits>=10;}, progress:function(){return chanceHits+' / 10 次';}},
        {key:'chance_30', name:'機會常客 II', desc:'累計觸發機會格 30 次', rewardItem:{type:'warmth',n:1,label:'保暖符'}, ok:function(){return chanceHits>=30;}, progress:function(){return chanceHits+' / 30 次';}},
        {key:'chance_60', name:'機會常客 III', desc:'累計觸發機會格 60 次', rewardDice:{t:10,n:1}, ok:function(){return chanceHits>=60;}, progress:function(){return chanceHits+' / 60 次';}},
        {key:'fate_10', name:'命運體驗 I', desc:'累計觸發命運格 10 次', rewardDice:{t:6,n:2}, ok:function(){return fateHits>=10;}, progress:function(){return fateHits+' / 10 次';}},
        {key:'fate_30', name:'命運體驗 II', desc:'累計觸發命運格 30 次', rewardItem:{type:'peace',n:1,label:'平安符'}, ok:function(){return fateHits>=30;}, progress:function(){return fateHits+' / 30 次';}},
        {key:'fate_60', name:'命運體驗 III', desc:'累計觸發命運格 60 次', rewardDice:{t:12,n:1}, ok:function(){return fateHits>=60;}, progress:function(){return fateHits+' / 60 次';}},
        {key:'reward_10', name:'獎勵獵人 I', desc:'累計觸發獎勵格 10 次', rewardDice:{t:8,n:2}, ok:function(){return rewardHits>=10;}, progress:function(){return rewardHits+' / 10 次';}},
        {key:'reward_30', name:'獎勵獵人 II', desc:'累計觸發獎勵格 30 次', rewardItem:{type:'warmth',n:1,label:'保暖符'}, ok:function(){return rewardHits>=30;}, progress:function(){return rewardHits+' / 30 次';}},
        {key:'reward_60', name:'獎勵獵人 III', desc:'累計觸發獎勵格 60 次', rewardItem:{type:'peace',n:1,label:'平安符'}, rewardDice:{t:6,n:1}, ok:function(){return rewardHits>=60;}, progress:function(){return rewardHits+' / 60 次';}}
      ]);
      return h3;
    }
    if(name === 'sign'){
      ensureDaily();
      var signed = MG.lastSign === mgToday();
      var nextStreak = signed ? MG.signStreak : (MG.signStreak >= 7 ? 1 : MG.signStreak + 1);
      var rewardNow = 300 + Math.max(1,nextStreak) * 100;
      var days = '';
      for(var sd=1; sd<=7; sd++){
        var active = (signed ? MG.signStreak : nextStreak) === sd;
        days += '<div style="flex:1;text-align:center;padding:6px 2px;border-radius:8px;' +
          (active?'background:rgba(255,215,0,.2);border:1px solid rgba(255,215,0,.55)':'background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1)') + '">' +
          '<div style="font-size:.62rem;color:rgba(255,255,255,.55)">第'+sd+'天</div>' +
          '<div style="font-size:.72rem;color:#FFD93D;font-weight:700">' + (300+sd*100) + '</div>' +
          '<div style="font-size:.6rem;color:rgba(255,255,255,.45)">金币</div></div>';
      }
      var checkText = MG._signing ? '正在读取论坛回复，请稍候…' :
        (MG.signCheck && MG.signCheck.date === mgToday() ?
          ('今日已检测到「新手保护区」回复 ' + (MG.signCheck.count||0) + ' / 5 次') :
          '尚未检测今日「新手保护区」回复');
      return '<div class="mg-card"><div class="mg-row"><span>连续签到</span><span class="mg-gold">'+MG.signStreak+' 天</span></div>' +
        '<div class="mg-row"><span>今日状态</span><span class="mg-tag">'+(signed?'已签到':'可签到')+'</span></div>' +
        '<div class="mg-muted">每天登录可领取金币；连续 7 天还有额外骰子。中断后从第 1 天重新开始。</div></div>' +
        '<div class="mg-card"><div style="font-weight:800;color:#FFD93D;margin-bottom:5px">📡 签到条件</div>' +
        '<div class="mg-muted">必须用当前 UID 在本机日期的当天，于「新手保护区」回复至少 5 次。系统会读取你的论坛回复记录，抓不到或不足 5 次都不能签到。</div>' +
        '<div class="mg-row" style="margin-top:8px"><span>检测状态</span><span class="mg-tag">'+checkText+'</span></div></div>' +
        '<div class="mg-card"><div style="display:flex;gap:5px;margin-bottom:10px">'+days+'</div>' +
        '<button class="mg-btn gold" style="width:100%" '+(signed||MG._signing?'disabled':'')+' onclick="MG.signIn()">' +
        (signed?'今日已签到':(MG._signing?'检测中…':'检测论坛回复并签到（成功签到可得 '+fmt(rewardNow)+' 金币'+(nextStreak===7?' + d6 ×1':'')+'）'))+'</button></div>';
    }
    if(name === 'help'){
      return '<div class="mg-card"><div style="font-weight:800;color:#FFD93D;margin-bottom:6px">💰 金币</div>' +
        '<div class="mg-muted">奖励格、圈数工资、任务和签到会产出金币；转盘产出节操、羽毛和稀有奖励。节操上限 5000、羽毛上限 2000，达到上限后转盘奖励会转为 30 天勋章，棋盘奖励会折算成金币。第 5 圈取得永久本期勋章后，将不再获得 30 天本期勋章，相关奖励改为 30 天触手或字母勋章。金币可用于商店购物和转盘付费。</div></div>' +
        '<div class="mg-card"><div style="font-weight:800;color:#FFD93D;margin-bottom:6px">🏦 银行</div>' +
        '<div class="mg-muted">银行只用于存放金币，存取自由，没有利息。银行里的钱不会被随意花掉，也算净资产。</div></div>' +
        '<div class="mg-card"><div style="font-weight:800;color:#FFD93D;margin-bottom:6px">🎡 转盘 / 📋 任务 / 📅 签到</div>' +
        '<div class="mg-muted">转盘每天 1 次免费（需当日新手保护区回复满 5 次，比照签到检测），也能花金币再转（可选 1/5/10/全部金币）。未抽中稀有奖时必得 10/30 节操或 10/30 羽毛之一；另有 10% 勋章组、1% 本地用户牌组、0.01% 往期返乡勋章永久兑换卷判定。若抽中勋章/牌组/永久兑换卷，本次只获得该稀有奖励（不并发节操/羽毛）。奖励总数会记录在背包与存档。</div></div>' +
        '<div class="mg-card"><div style="font-weight:800;color:#FFD93D;margin-bottom:6px">🎒 背包</div>' +
        '<div class="mg-muted">保暖符用于减少冻结回合；平安符在遭遇退后惩罚时可抵消。点击背包里的 i 可查看完整说明。</div></div>';
    }
    if(name === 'rank'){
      var rank = [];
      try{ rank = JSON.parse(localStorage.getItem('mg_rank_v33') || '[]') || []; }catch(e){ rank = []; }
      var me = {id:G.userId || '我', uid:(typeof getLoginUid_==='function'?getLoginUid_():(G.forumUid||'')), net:netWorth(), at:new Date().toISOString()};
      var found = false;
      for(var k=0;k<rank.length;k++){ if(String(rank[k].id) === String(me.id)){ rank[k] = Object.assign({}, rank[k], me); found = true; break; } }
      if(!found) rank.push(me);
      rank.sort(function(a,b){ return (b.net||0)-(a.net||0); });
      if(rank.length > 30) rank = rank.slice(0,30);
      try{ localStorage.setItem('mg_rank_v33', JSON.stringify(rank)); }catch(e){}
      var displayRank = (MG._cloudRank && MG._cloudRank.length) ? MG._cloudRank : rank;
      var h4 = '<div class="mg-card"><div class="mg-row"><span>我的净资产</span><span class="mg-gold">💰 ' + fmt(netWorth()) + '</span></div>' +
        '<div class="mg-muted">净资产 = 钱包 + 银行。排行以云端玩家记录为准（会结合实际游玩玩家数据）。' + (MG._cloudRankLoading ? ' 正在同步云端排行…' : '') + '</div></div><div class="mg-card">';
      if(!displayRank.length){ h4 += '<div class="mg-muted">暂无排行数据</div>'; }
      for(var q=0;q<Math.min(20,displayRank.length);q++){
        var r = displayRank[q];
        var isMe = String(r.id||'') === String(me.id);
        h4 += '<div class="mg-row"><span>#' + (q+1) + ' ' + (isMe ? '我 · ' : '') + (r.id||'-') + (r.uid?'<span style="opacity:.55;font-size:.72em"> (UID '+r.uid+')</span>':'') + '</span><span class="mg-gold">' + fmt(r.net||0) + '</span></div>';
      }
      h4 += '</div>';
      // async refresh cloud rank
      if(!MG._cloudRankLoading){
        MG._cloudRankLoading = true;
        fetchCloudRank_().then(function(list){
          MG._cloudRank = list || [];
          MG._cloudRankLoading = false;
          try{ if(document.getElementById('mg-panel-title') && document.getElementById('mg-panel-title').textContent.indexOf('排行')>=0) openPanel('rank'); }catch(e){}
        }).catch(function(){ MG._cloudRankLoading = false; });
      }
      return h4;
    }
    return '';
  }

  // ---------- 操作 ----------
  async function signIn(){
    ensureDaily();
    var today = mgToday();
    if(MG.lastSign === today){ if(typeof setMsg === 'function') setMsg('今天已经签到过了'); return; }
    if(MG._signing) return;
    var uid = '';
    try{ uid = String(G.forumUid || localStorage.getItem('boardGameLoginUid_v1') || MG.user || '').trim(); }catch(e){}
    if(!uid){
      if(typeof setMsg === 'function') setMsg('签到失败：请先用论坛 UID 登入');
      return;
    }
    var cached = (MG.signCheck && MG.signCheck.date === today) ? (parseInt(MG.signCheck.count, 10) || 0) : 0;
    MG._signing = true;
    MG.signCheck = {date:today, count:cached};
    saveMG();
    openPanel('sign');

    var count = cached;
    if(count < 5){
      try{
        count = await countTodayNewbieReplies_(uid);
      }catch(e){
        MG._signing = false;
        MG.signCheck = {date:today, count:0};
        saveMG();
        openPanel('sign');
        if(typeof setMsg === 'function') setMsg('签到失败：无法读取论坛回复，请稍后再试');
        return;
      }
    }
    MG._signing = false;
    MG.signCheck = {date:today, count:count};
    saveMG();

    if(count < 5){
      openPanel('sign');
      if(typeof setMsg === 'function') setMsg('签到失败：今日「新手保护区」回复 ' + count + ' / 5 次');
      return;
    }

    if(MG.lastSign === mgYesterday()) MG.signStreak = (MG.signStreak || 0) + 1;
    else MG.signStreak = 1;
    if(MG.signStreak > 7) MG.signStreak = 1;
    MG.lastSign = today;
    MG.stats.signs = (MG.stats.signs || 0) + 1;
    var reward = 300 + MG.signStreak * 100;
    addCoins(reward, '每日签到');
    if(MG.signStreak === 7){
      G.dice = G.dice || {}; G.dice[6] = (G.dice[6] || 0) + 1;
      if(typeof updateDiceUI === 'function') updateDiceUI();
    }
    saveMG(); openPanel('sign');
    if(typeof logBoardSignInToGAS_ === 'function') logBoardSignInToGAS_({date:today, streak:MG.signStreak, reward:reward, newbieCount:count});
    if(typeof saveMGToCloud_ === 'function') saveMGToCloud_('signin');
    var rewardMsg = '已经成功签到！<br><br>领取金币：<span style="color:#FFD93D;font-weight:800;font-size:1.25em">+' + fmt(reward) + '</span>' + (MG.signStreak===7 ? '<br><span style="color:#90CAF9">连续 7 天额外奖励：d6 ×1</span>' : '') + '<br><br><span style="opacity:.75;font-size:.88em">连续签到：第 ' + MG.signStreak + ' 天</span>';
    if(typeof showV3Alert_ === 'function'){
      showV3Alert_('📅 签到成功', rewardMsg);
    }
    if(typeof setMsg === 'function') setMsg('签到成功：+' + fmt(reward) + ' 金币' + (MG.signStreak===7?' + d6 ×1':''));
  }
  function bankAction(type){
    var el = document.getElementById('mg-bank-amt');
    var amt = parseInt(el ? el.value : 0, 10) || 0;
    if(type === 'deposit'){
      if(amt <= 0 || MG.coins < amt) return;
      MG.coins -= amt; MG.bank += amt;
    }else if(type === 'withdraw'){
      if(amt <= 0 || MG.bank < amt) return;
      MG.bank -= amt; MG.coins += amt;
    }else if(type === 'depositAll'){
      if(MG.coins <= 0) return;
      MG.bank += MG.coins; MG.coins = 0;
    }else if(type === 'withdrawAll'){
      if(MG.bank <= 0) return;
      MG.coins += MG.bank; MG.bank = 0;
    }else return;
    saveMG(); renderAll(); openPanel('bank');
    if(typeof setMsg === 'function') setMsg('银行操作完成');
  }
  function buyShop(id, price){
    if(MG.coins < price){ if(typeof setMsg === 'function') setMsg('金币不足'); return; }
    spendCoins(price);
    if(id === 'warmth' || id === 'peace'){
      if(!G.backpack) G.backpack = [];
      G.backpack.push({type:id, name:(id==='warmth'?'保暖符':'平安符')});
      if(typeof updateBackpackBtn === 'function') updateBackpackBtn();
      if(typeof syncBackpack === 'function') syncBackpack();
      if(typeof renderBagPanel === 'function') renderBagPanel();
    }else{
      var sides = parseInt(id.replace('d',''), 10);
      if(sides >= 4){
        G.dice = G.dice || {};
        G.dice[sides] = (G.dice[sides] || 0) + 1;
        if(typeof updateDiceUI === 'function') updateDiceUI();
      }
    }
    saveMG(); openPanel('shop');
    if(typeof setMsg === 'function') setMsg('购买成功！');
  }
  function pickWeighted_(list){
    var sum = 0, i;
    for(i = 0; i < list.length; i++) sum += (list[i].weight || 0);
    var r = Math.random() * sum, cur = 0;
    for(i = 0; i < list.length; i++){
      cur += (list[i].weight || 0);
      if(r <= cur) return list[i];
    }
    return list[list.length - 1];
  }
  function pickRandom_(list){
    return list[Math.floor(Math.random() * list.length)];
  }
  function wheelMedalPool_(){
    return WHEEL_MEDAL_PRIZES.filter(function(p){
      return !(G.medals && G.medals.permCurrent && p.id === 'medalCurrent30d');
    });
  }
  function resolveWheelPrize_(p){
    if(!p) return p;
    if(p.kind === 'seiso' || p.kind === 'feather'){
      if(!G.rewards) G.rewards = {seiso:0, feather:0};
      var cap = p.kind === 'seiso' ? 5000 : 2000;
      var cur = Math.max(0, parseInt(G.rewards[p.kind], 10) || 0);
      if(cur > cap){ cur = cap; G.rewards[p.kind] = cap; }
      // 已满才转为 30 天勋章；未满时只补到上限，让 4995 能升到 5000。
      if(cur >= cap) return pickRandom_(wheelMedalPool_());
    }
    return p;
  }
  function recordWheelPrize_(p){
    if(!p) return p;
    p = resolveWheelPrize_(p);
    if(p.id === 'medalCurrent30d' && G.medals && G.medals.permCurrent) p = pickRandom_(wheelMedalPool_());
    if(p.kind === 'seiso' || p.kind === 'feather'){
      if(!G.rewards) G.rewards = {seiso:0, feather:0};
      var cap = p.kind === 'seiso' ? 5000 : 2000;
      var cur = Math.max(0, parseInt(G.rewards[p.kind], 10) || 0);
      var realAdd = Math.min(parseInt(p.amount, 10) || 0, Math.max(0, cap - cur));
      G.rewards[p.kind] = Math.min(cap, cur + realAdd);
      noteRewardTotal(p.kind, realAdd);
      if(typeof saveRewards_ === 'function') saveRewards_(G.userId);
      if(typeof updateRewardBar_ === 'function') updateRewardBar_();
    }else{
      noteRewardTotal(p.totalKey, 1);
      G.medals = G.medals || {log:[]};
      if(!Array.isArray(G.medals.log)) G.medals.log = [];
      G.medals.log.unshift({name:p.label, icon:p.icon || '🏅', at:new Date().toISOString()});
      if(G.medals.log.length > 80) G.medals.log.length = 80;
      if(p.id === 'medalCurrent30d') G.medals.current30d = (G.medals.current30d || 0) + 30;
      if(p.id === 'medalTentacle30d') G.medals.tentacle30d = (G.medals.tentacle30d || 0) + 30;
      if(p.id === 'medalLetter30d') G.medals.letter30d = (G.medals.letter30d || 0) + 30;
      try{
        var k = 'bgame_v3_' + G.userId;
        var o = JSON.parse(localStorage.getItem(k) || '{}');
        o.medals = G.medals;
        localStorage.setItem(k, JSON.stringify(o));
      }catch(e){}
      if(typeof saveBoardV3ToGAS_ === 'function') saveBoardV3ToGAS_();
    }
    if(typeof logBoardRewardToGAS_ === 'function'){
      logBoardRewardToGAS_(p.label, p.kind, p.amount || 1,
        MG.rewardTotals[p.totalKey || p.kind] || 0);
    }
    if(typeof renderBagPanel === 'function') renderBagPanel();
    return p;
  }
  async function spinWheel(mode){
    ensureDaily();
    if(MG._spinning){ if(typeof setMsg === 'function') setMsg('转盘正在转动，请稍候'); return; }
    // 相容舊呼叫：true=付費1次, false=免費1次
    if(mode === true) mode = 'paid1';
    if(mode === false || mode == null) mode = 'free';
    var costPer = 300;
    var isFree = (mode === 'free');

    if(isFree){
      if(MG.lastSpin === mgToday()){ if(typeof setMsg === 'function') setMsg('今日免费次数已用完'); return; }
      var uid = '';
      try{ uid = String(G.forumUid || localStorage.getItem('boardGameLoginUid_v1') || MG.user || '').trim(); }catch(e){}
      if(!uid){ if(typeof setMsg === 'function') setMsg('请先用论坛 UID 登入'); return; }
      MG._spinning = true;
      if(typeof setMsg === 'function') setMsg('正在检查新手保护区回复次数…');
      try{ if(typeof window.showV3Alert_ === 'function'){ window.showV3Alert_('🎡 正在读取回复', '正在读取新手保护区回复记录，请稍候片刻…<br><span style="opacity:.75;font-size:12px">确认通过后会自动旋转</span>'); } }catch(e){}
      try{
        var cnt = await countTodayNewbieReplies_(uid);
        try{ if(typeof window.closeV3Alert_ === 'function') window.closeV3Alert_(); }catch(e){}
        if(cnt < 5){
          MG._spinning = false;
          if(typeof setMsg === 'function') setMsg('请完成五次回复(新手保护区)才有免费转一次的机会（今日 '+cnt+' / 5）');
          try{ if(typeof window.showV3Alert_ === 'function') window.showV3Alert_('🎡 免费旋转未达条件', '请完成五次回复（新手保护区）才有免费转一次的机会。<br>今日进度：<b>'+cnt+' / 5</b>'); }catch(e){}
          return;
        }
      }catch(e){
        try{ if(typeof window.closeV3Alert_ === 'function') window.closeV3Alert_(); }catch(e){}
        MG._spinning = false;
        if(typeof setMsg === 'function') setMsg('无法读取论坛回复，请稍后再试');
        try{ if(typeof window.showV3Alert_ === 'function') window.showV3Alert_('🎡 读取失败', '无法读取论坛回复，请稍后再试。'); }catch(e){}
        return;
      }
      MG._spinning = false;
    }

    var times = 1;
    if(mode === 'paid5') times = 5;
    else if(mode === 'paid10') times = 10;
    else if(mode === 'all') times = Math.floor((parseInt(MG.coins,10)||0) / costPer);
    else if(mode === 'paid1') times = 1;

    if(!isFree){
      if(times <= 0){ if(typeof setMsg === 'function') setMsg('金币不足，无法转盘'); return; }
      var totalCost = times * costPer;
      if(MG.coins < totalCost){
        if(typeof window.showV3Alert_ === 'function') window.showV3Alert_('💰 金币不足', '当前金币 <b>' + fmt(MG.coins) + '</b>，本次需要 <b>' + fmt(totalCost) + '</b> 金币（'+times+' 次）。');
        else if(typeof alert === 'function') alert('金币不足');
        if(typeof setMsg === 'function') setMsg('金币不足，转盘需要 ' + totalCost + ' 金币');
        return;
      }
    }

    if(!isFree){ spendCoins(times * costPer); }
    else { MG.lastSpin = mgToday(); }

    MG._spinning = true;
    var w = document.getElementById('mg-wheel');
    if(w){ w.classList.remove('spin'); void w.offsetWidth; w.classList.add('spin'); }

    var doOne = function(){
      MG.tasks.spins++;
      MG.stats.spins = (MG.stats.spins || 0) + 1;
      var base = pickWeighted_(WHEEL_COMMON_PRIZES);
      var rare = null;
      if(Math.random() < 0.10) rare = pickRandom_(wheelMedalPool_());
      else if(Math.random() < 0.01) rare = pickRandom_(WHEEL_BADGE_PRIZES);
      else if(Math.random() < 0.0001) rare = WHEEL_PERMANENT_PRIZE;
      var results = rare ? [rare] : [base];
      results = results.map(recordWheelPrize_);
      return results.map(function(p){ return (p.icon || '🎁') + ' ' + p.label; }).join(' + ');
    };

    var finish = function(lines){
      MG.lastWheelResult = lines.slice(-6).join('\n');
      MG._spinning = false;
      saveMG();
      if(typeof syncBackpack === 'function') syncBackpack();
      if(typeof saveMGToCloud_ === 'function') saveMGToCloud_('wheel_spin');
      openPanel('wheel');
      if(typeof setMsg === 'function') setMsg('转盘完成 ' + lines.length + ' 次');
      if(lines.length > 1 && typeof window.showV3Alert_ === 'function'){
        var showLines = lines.slice(0, 30);
        var more = lines.length > 30 ? '<br><span style="opacity:.7">...其余 ' + (lines.length-30) + ' 次已省略（奖励已入账）</span>' : '';
        window.showV3Alert_('🎡 转盘结果（' + lines.length + ' 次）', showLines.map(function(x,i){ return (i+1)+'. '+x; }).join('<br>') + more);
      } else if(lines.length === 1 && typeof setMsg === 'function') {
        setMsg('转盘获得：' + lines[0]);
      }
    };

    if(times <= 1){
      setTimeout(function(){
        var line = doOne();
        finish([line]);
      }, 850);
    } else {
      // 批量：快速結算
      var lines = [];
      for(var i=0;i<times;i++) lines.push(doOne());
      setTimeout(function(){ finish(lines); }, 350);
    }
  }
  function claimTask(k, coins, extra){
    ensureDaily();
    if(MG.tasks.claimed[k]) return;
    if(k === 'r5' && MG.tasks.rolls < 5) return;
    if(k === 'l1' && MG.tasks.laps < 1) return;
    if(k === 's1' && MG.tasks.spins < 1) return;
    MG.tasks.claimed[k] = true; saveMG();
    if(coins > 0) addCoins(coins, '每日任务');
    if(extra === 'd6'){
      G.dice = G.dice || {}; G.dice[6] = (G.dice[6] || 0) + 1;
      if(typeof updateDiceUI === 'function') updateDiceUI();
    }
    if(extra === 'warmth'){
      if(!G.backpack) G.backpack = [];
      G.backpack.push({type:'warmth', name:'保暖符'});
      if(typeof updateBackpackBtn === 'function') updateBackpackBtn();
      if(typeof syncBackpack === 'function') syncBackpack();
      if(typeof renderBagPanel === 'function') renderBagPanel();
    }
    saveMG(); openPanel('task');
    if(typeof setMsg === 'function') setMsg('任务奖励已领取');
  }
  function grantAchMedal_(id, label){
    try{
      G.medals = G.medals || { permCurrent:false, legacyChances:0, letter30d:0, current30d:0, tentacle30d:0, log:[] };
      G.medals.log = Array.isArray(G.medals.log) ? G.medals.log : [];
      if(id === 'medalCurrent30d') G.medals.current30d = (G.medals.current30d || 0) + 30;
      if(id === 'medalTentacle30d') G.medals.tentacle30d = (G.medals.tentacle30d || 0) + 30;
      if(id === 'medalLetter30d') G.medals.letter30d = (G.medals.letter30d || 0) + 30;
      G.medals.log.unshift({time:Date.now(), msg:label + ' x1（成就奖励）'});
      if(G.medals.log.length>50) G.medals.log.length = 50;
      if(typeof noteRewardTotal === 'function') noteRewardTotal(id, 1);
      if(typeof addMedalLog_ === 'function') addMedalLog_(label + '（成就）', '🏅');
    }catch(e){}
  }
  function grantAchItem_(type, n, label){
    try{
      G.backpack = G.backpack || [];
      for(var i=0;i<(parseInt(n,10)||1);i++) G.backpack.push({type:type, name:label || type});
      if(typeof updateBackpackBtn === 'function') updateBackpackBtn();
      if(typeof renderBagPanel === 'function') renderBagPanel();
      if(typeof syncBackpack === 'function') syncBackpack();
    }catch(e){}
  }
  function grantAchDice_(t, n){
    try{
      G.dice = G.dice || {};
      var face = parseInt(t,10)||6;
      var cnt = parseInt(n,10)||1;
      G.dice[face] = (G.dice[face]||0) + cnt;
      if(typeof updateDiceUI === 'function') updateDiceUI();
    }catch(e){}
  }
  function claimAch(k){
    if(MG.achClaimed[k]) return;
    var defs = {
      a1:{coins:200, ok:function(){ return (MG.stats.coinsEarned||0)>=5000; }},
      a2:{coins:500, ok:function(){ return (MG.stats.coinsEarned||0)>=20000; }},
      wealth_50k:{coins:800, medal:'medalLetter30d', medalLabel:'30天字母勋章', ok:function(){ return (MG.stats.coinsEarned||0)>=50000; }},
      wealth_100k:{coins:1200, medal:'medalTentacle30d', medalLabel:'30天触手勋章', ok:function(){ return (MG.stats.coinsEarned||0)>=100000; }},
      a3:{coins:300, ok:function(){ return (MG.lastLap||0)>=10; }},
      lap_30:{coins:600, medal:'medalLetter30d', medalLabel:'30天字母勋章', ok:function(){ return (MG.lastLap||0)>=30; }},
      lap_60:{coins:1000, medal:'medalTentacle30d', medalLabel:'30天触手勋章', ok:function(){ return (MG.lastLap||0)>=60; }},
      roll_100:{coins:200, ok:function(){ return (MG.stats.rolls||0)>=100; }},
      roll_300:{coins:400, medal:'medalLetter30d', medalLabel:'30天字母勋章', ok:function(){ return (MG.stats.rolls||0)>=300; }},
      roll_1000:{coins:800, medal:'medalTentacle30d', medalLabel:'30天触手勋章', ok:function(){ return (MG.stats.rolls||0)>=1000; }},
      spin_20:{coins:200, ok:function(){ return (MG.stats.spins||0)>=20; }},
      spin_50:{coins:400, medal:'medalLetter30d', medalLabel:'30天字母勋章', ok:function(){ return (MG.stats.spins||0)>=50; }},
      spin_200:{coins:800, medal:'medalTentacle30d', medalLabel:'30天触手勋章', ok:function(){ return (MG.stats.spins||0)>=200; }},
      sign_7:{coins:200, ok:function(){ return (MG.signStreak||0)>=7 || (MG.stats.signs||0)>=7; }},
      sign_14:{coins:350, ok:function(){ return (MG.signStreak||0)>=14 || (MG.stats.signs||0)>=14; }},
      sign_30:{coins:500, medal:'medalLetter30d', medalLabel:'30天字母勋章', ok:function(){ return (MG.stats.signs||0)>=30; }},
      seiso_100:{coins:100, ok:function(){ return ((window.G&&G.rewards&&G.rewards.seiso)||0)>=100; }},
      seiso_300:{coins:150, ok:function(){ return ((window.G&&G.rewards&&G.rewards.seiso)||0)>=300; }},
      seiso_500:{coins:200, ok:function(){ return ((window.G&&G.rewards&&G.rewards.seiso)||0)>=500; }},
      seiso_1000:{coins:300, medal:'medalLetter30d', medalLabel:'30天字母勋章', ok:function(){ return ((window.G&&G.rewards&&G.rewards.seiso)||0)>=1000; }},
      seiso_2000:{coins:500, medal:'medalTentacle30d', medalLabel:'30天触手勋章', ok:function(){ return ((window.G&&G.rewards&&G.rewards.seiso)||0)>=2000; }},
      seiso_5000:{coins:800, medal:'medalTentacle30d', medalLabel:'30天触手勋章', ok:function(){ return ((window.G&&G.rewards&&G.rewards.seiso)||0)>=5000; }},
      feather_100:{coins:100, ok:function(){ return ((window.G&&G.rewards&&G.rewards.feather)||0)>=100; }},
      feather_300:{coins:150, ok:function(){ return ((window.G&&G.rewards&&G.rewards.feather)||0)>=300; }},
      feather_500:{coins:200, ok:function(){ return ((window.G&&G.rewards&&G.rewards.feather)||0)>=500; }},
      feather_1000:{coins:300, medal:'medalLetter30d', medalLabel:'30天字母勋章', ok:function(){ return ((window.G&&G.rewards&&G.rewards.feather)||0)>=1000; }},
      feather_2000:{coins:500, medal:'medalTentacle30d', medalLabel:'30天触手勋章', ok:function(){ return ((window.G&&G.rewards&&G.rewards.feather)||0)>=2000; }},
      medal_5:{coins:400, medal:'medalLetter30d', medalLabel:'30天字母勋章', ok:function(){ var rt=getRewardTotals(); return ((rt.medalCurrent30d||0)+(rt.medalTentacle30d||0)+(rt.medalLetter30d||0)+(rt.badgeCurrentLocal||0)+(rt.badgeLegacyLocal||0)+(rt.medalHomecomingPermanent||0))>=5; }},
      medal_20:{coins:800, medal:'medalTentacle30d', medalLabel:'30天触手勋章', ok:function(){ var rt=getRewardTotals(); return ((rt.medalCurrent30d||0)+(rt.medalTentacle30d||0)+(rt.medalLetter30d||0)+(rt.badgeCurrentLocal||0)+(rt.badgeLegacyLocal||0)+(rt.medalHomecomingPermanent||0))>=20; }},
      // 探索成就
      move_30:{dice:{t:4,n:2}, ok:function(){ return (G.moveCount||0)>=30; }},
      move_100:{dice:{t:6,n:2}, ok:function(){ return (G.moveCount||0)>=100; }},
      move_300:{dice:{t:8,n:2}, ok:function(){ return (G.moveCount||0)>=300; }},
      // 银行成就
      bank_2000:{item:{type:'warmth',n:1,label:'保暖符'}, ok:function(){ return (MG.bank||0)>=2000; }},
      bank_10000:{item:{type:'peace',n:1,label:'平安符'}, ok:function(){ return (MG.bank||0)>=10000; }},
      bank_30000:{dice:{t:10,n:1}, item:{type:'warmth',n:1,label:'保暖符'}, ok:function(){ return (MG.bank||0)>=30000; }},
      // 持币成就
      cash_2000:{dice:{t:4,n:3}, ok:function(){ return (MG.coins||0)>=2000; }},
      cash_8000:{dice:{t:6,n:3}, ok:function(){ return (MG.coins||0)>=8000; }},
      cash_20000:{dice:{t:12,n:1}, ok:function(){ return (MG.coins||0)>=20000; }},
      // 骰子收藏成就
      dicebag_10:{item:{type:'warmth',n:1,label:'保暖符'}, ok:function(){ var d=G.dice||{}; return ((d[4]||0)+(d[6]||0)+(d[8]||0)+(d[10]||0)+(d[12]||0))>=10; }},
      dicebag_30:{item:{type:'peace',n:1,label:'平安符'}, ok:function(){ var d=G.dice||{}; return ((d[4]||0)+(d[6]||0)+(d[8]||0)+(d[10]||0)+(d[12]||0))>=30; }},
      dicebag_60:{dice:{t:10,n:2}, ok:function(){ var d=G.dice||{}; return ((d[4]||0)+(d[6]||0)+(d[8]||0)+(d[10]||0)+(d[12]||0))>=60; }},
      // 综合成就
      combo_10:{dice:{t:6,n:1}, ok:function(){ return (MG.lastLap||0)>=10 && (MG.stats.rolls||0)>=50; }},
      combo_30:{item:{type:'peace',n:1,label:'平安符'}, dice:{t:8,n:1}, ok:function(){ return (MG.lastLap||0)>=30 && (MG.stats.rolls||0)>=150; }},
      combo_60:{dice:{t:12,n:2}, item:{type:'warmth',n:1,label:'保暖符'}, ok:function(){ return (MG.lastLap||0)>=60 && (MG.stats.rolls||0)>=300; }},
      // 格子觸發成就
      chance_10:{dice:{t:4,n:2}, ok:function(){ return (MG.stats.chanceHits||0)>=10; }},
      chance_30:{item:{type:'warmth',n:1,label:'保暖符'}, ok:function(){ return (MG.stats.chanceHits||0)>=30; }},
      chance_60:{dice:{t:10,n:1}, ok:function(){ return (MG.stats.chanceHits||0)>=60; }},
      fate_10:{dice:{t:6,n:2}, ok:function(){ return (MG.stats.fateHits||0)>=10; }},
      fate_30:{item:{type:'peace',n:1,label:'平安符'}, ok:function(){ return (MG.stats.fateHits||0)>=30; }},
      fate_60:{dice:{t:12,n:1}, ok:function(){ return (MG.stats.fateHits||0)>=60; }},
      reward_10:{dice:{t:8,n:2}, ok:function(){ return (MG.stats.rewardHits||0)>=10; }},
      reward_30:{item:{type:'warmth',n:1,label:'保暖符'}, ok:function(){ return (MG.stats.rewardHits||0)>=30; }},
      reward_60:{item:{type:'peace',n:1,label:'平安符'}, dice:{t:6,n:1}, ok:function(){ return (MG.stats.rewardHits||0)>=60; }}
    };
    var def = defs[k];
    if(!def || !def.ok()) return;
    MG.achClaimed[k] = true; saveMG();
    if(def.coins > 0) addCoins(def.coins, '成就奖励');
    if(def.medal) grantAchMedal_(def.medal, def.medalLabel || def.medal);
    if(def.dice) grantAchDice_(def.dice.t, def.dice.n);
    if(def.item) grantAchItem_(def.item.type, def.item.n, def.item.label);
    if(typeof saveBoardV3ToGAS_ === 'function') { try{ saveBoardV3ToGAS_(); }catch(e){} }
    if(typeof syncBackpack === 'function') { try{ syncBackpack(); }catch(e){} }
    openPanel('ach');
    if(typeof setMsg === 'function') setMsg('成就奖励已领取');
  }
  function showItemHelp(type){
    var info = {
      warmth:{name:'保暖符', desc:'冻结时使用 1 个，立即减少 1 回合冻结。可在奖励格掉落或在商店购买。'},
      peace:{name:'平安符', desc:'遭遇「退后」惩罚时可选择使用，抵消本次退后效果。可在机会卡获得或在商店购买。'},
      unfreeze:{name:'解冻道具', desc:'冻结时使用 1 个，立即解除所有冻结回合。'}
    }[type] || {name:type, desc:'特殊道具，可在需要时使用。'};
    if(typeof showOv === 'function'){
      try{
        showOv({cls:'chance', icon:'🎁', type:'道具说明', dice:'', name:info.name, desc:info.desc,
          btns:[{lbl:'知道了', k:'mgok', gold:true}]});
        regA('mgok', function(){ closeOv(); });
      }catch(e){ alert(info.name + '：' + info.desc); }
    }else alert(info.name + '：' + info.desc);
  }

  // ---------- 钩子 ----------
  var _origShowScreen = window.showScreen;
  window.showScreen = function(id){
    var r = _origShowScreen && _origShowScreen.apply(this, arguments);
    if(id === 'screen-main') MG.onMainShown();
    return r;
  };
  var _origUseBalance = window.useBalance;
  window.useBalance = function(){
    var r = _origUseBalance && _origUseBalance.apply(this, arguments);
    setTimeout(function(){ MG.onMainShown(); }, 60);
    return r;
  };
  var _origS2Start = window.s2Start;
  window.s2Start = function(){
    var r = _origS2Start && _origS2Start.apply(this, arguments);
    MG.onMainShown();
    return r;
  };
  var _origUpdateBar = window.updateBar;
  window.updateBar = function(){
    var r = _origUpdateBar && _origUpdateBar.apply(this, arguments);
    try{
      if(!MG.user && G.userId){ MG.user = G.userId; loadMG(); }
      ensureDaily();
      var _gLap = Math.max(0, parseInt(G.lap,10)||0);
      var _mLap = Math.max(0, parseInt(MG.lastLap,10)||0);
      if(_gLap !== _mLap){
        if(_gLap > _mLap){
          // 正常前进：触发圈数奖励/任务统计
          MG.lastLap = _gLap;
          lapEvent(_mLap, _gLap);
          saveMG();
        } else {
          // G.lap 比 MG.lastLap 小：以 G.lap（棋盤存檔/管理員修正）為準，向下同步 MG，不把 G.lap 拉高
          MG.lastLap = _gLap;
          if(MG.stats) MG.stats.laps = _gLap;
          if(MG.tasks && typeof MG.tasks==='object') MG.tasks.laps = _gLap;
          saveMG();
          try{ if(typeof window.updateLapUI_==='function') window.updateLapUI_(); else if(typeof updateLapUI_==='function') updateLapUI_(); }catch(e){}
          try{ if(typeof window.renderRewardPanel_==='function') window.renderRewardPanel_(); }catch(e){}
        }
      }
      renderBar();
    }catch(e){}
    return r;
  };
  var _origDoRoll = window.doRoll;
  window.doRoll = function(){
    try{
      var busy = G.pending || G.frozen > 0 || ![4,6,8,10,12].some(function(t){ return G.dice[t] > 0; });
      if(!busy){
        var inp = document.getElementById('roll-count');
        var rn = Math.max(1, parseInt(inp ? inp.value : 1, 10) || 1);
        MG.stats.rolls += rn;
        ensureDaily(); MG.tasks.rolls += rn;
        saveMG();
      }
    }catch(e){}
    return _origDoRoll && _origDoRoll.apply(this, arguments);
  };
  var _origAddReward = window.addRewardFromText_;
  window.addRewardFromText_ = function(t){
    var r = _origAddReward && _origAddReward.apply(this, arguments);
    try{
      if(typeof t === 'string'){
        var em = (typeof G !== 'undefined' && G._v3EffectMult) ? G._v3EffectMult : 1;
        var m = t.match(/节操\+(\d+)/);
        if(m) addCoins((parseInt(m[1],10)||0) * em, '奖励格');
        var f = t.match(/羽毛\+(\d+)/);
        if(f) addCoins((parseInt(f[1],10)||0) * em, '奖励格');
      }
    }catch(e){}
    return r;
  };
  var _origEndTurn = window.endTurn;
  window.endTurn = function(){
    try{
      // 连续投掷时保留本轮的倍数，最后一投结束后再清理。
      if(typeof G !== 'undefined' && typeof G.nextRollCb === 'function') return _origEndTurn && _origEndTurn.apply(this, arguments);
      G._v3EffectMult = 1;
      G._v3RollMult = 1;
    }catch(e){}
    return _origEndTurn && _origEndTurn.apply(this, arguments);
  };

  MG.initForUser = initForUser;
  MG.onMainShown = onMainShown;
  MG.renderBar = renderBar;
  MG.renderAll = renderAll;
  MG.openPanel = openPanel;
  MG.closePanel = closePanel;
  MG.bankAction = bankAction;
  MG.signIn = signIn;
  MG.buyShop = buyShop;
  MG.spinWheel = spinWheel;
  MG.claimTask = claimTask;
  MG.claimAch = claimAch;
  function toggleAchCat(id){
    MG.ui = MG.ui || {achCollapsed:{}};
    MG.ui.achCollapsed = MG.ui.achCollapsed || {};
    MG.ui.achCollapsed[id] = !MG.ui.achCollapsed[id];
    saveMG(); openPanel('task');
  }
  MG.toggleAchCat = toggleAchCat;
  MG.showItemHelp = showItemHelp;
  MG.addCoins = addCoins;
  MG.spendCoins = spendCoins;
  MG.netWorth = netWorth;
  MG.getRewardTotals = getRewardTotals;
  MG.mergeRewardTotals = mergeRewardTotals;
  MG.noteRewardTotal = noteRewardTotal;
  MG.countTodayNewbieReplies = countTodayNewbieReplies_;
  window.__getMGPortableData = function(){
    return {
      coins: MG.coins, bank: MG.bank,
      lastSign: MG.lastSign, lastSpin: MG.lastSpin, signStreak: MG.signStreak,
      tasks: MG.tasks, achClaimed: MG.achClaimed,
      stats: MG.stats, lastLap: MG.lastLap,
      rewardTotals: getRewardTotals(),
      lastWheelResult: MG.lastWheelResult || '',
      signCheck: MG.signCheck || {date:'', count:0}
    };
  };
  function mergeMGPortableData_(o, opt){
    if(!o || typeof o !== 'object') return;
    var preferLocal = !!(opt && opt.preferLocal);
    var hasLocalMG = !!(MG && (parseInt(MG.coins,10)||0)>0 || (parseInt(MG.bank,10)||0)>0 || (parseInt(MG.lastLap,10)||0)>0 || (MG.stats && (parseInt(MG.stats.rolls,10)||0)>0) || (MG.achClaimed && Object.keys(MG.achClaimed).length>0));
    var cloudLooksEmptyMG = !o || (((parseInt(o.coins,10)||0)===0) && ((parseInt(o.bank,10)||0)===0) && ((parseInt(o.lastLap,10)||0)===0) && !o.stats && !o.tasks && !o.achClaimed);
    var trustCloudMG = preferLocal && !cloudLooksEmptyMG; // 強制雲端且雲端不是空殼
    var inCoins = (o.coins!=null && isFinite(parseInt(o.coins,10))) ? (parseInt(o.coins,10)||0) : null;
    var inBank  = (o.bank!=null  && isFinite(parseInt(o.bank,10)))  ? (parseInt(o.bank,10)||0)  : null;
    if(trustCloudMG){
      if(inCoins!=null) MG.coins = Math.max(0, inCoins);
      if(inBank!=null)  MG.bank  = Math.max(0, inBank);
    } else {
      // 一般模式/雲端空殼：保留本機較大值，避免被舊雲端/空資料清零
      if(inCoins!=null) MG.coins = Math.max(parseInt(MG.coins,10)||0, Math.max(0,inCoins));
      if(inBank!=null)  MG.bank  = Math.max(parseInt(MG.bank,10)||0, Math.max(0,inBank));
    }
    MG.lastSign = MG.lastSign || o.lastSign || '';
    MG.lastSpin = MG.lastSpin || o.lastSpin || '';
    MG.signStreak = Math.max(parseInt(MG.signStreak,10)||0, parseInt(o.signStreak,10)||0);
    var inTasks = (o.tasks && typeof o.tasks === 'object') ? o.tasks : null;
    if(inTasks){
      MG.tasks = MG.tasks || {date:'',rolls:0,laps:0,spins:0,claimed:{}};
      if(!MG.tasks.date) MG.tasks.date = inTasks.date || '';
      if(MG.tasks.date === inTasks.date){
        MG.tasks.rolls = Math.max(parseInt(MG.tasks.rolls,10)||0, parseInt(inTasks.rolls,10)||0);
        MG.tasks.laps = Math.max(parseInt(MG.tasks.laps,10)||0, parseInt(inTasks.laps,10)||0);
        MG.tasks.spins = Math.max(parseInt(MG.tasks.spins,10)||0, parseInt(inTasks.spins,10)||0);
        var ic = (inTasks.claimed && typeof inTasks.claimed==='object') ? inTasks.claimed : {};
        MG.tasks.claimed = Object.assign({}, ic, MG.tasks.claimed || {});
      }
    }
    var inAch = (o.achClaimed && typeof o.achClaimed === 'object') ? o.achClaimed : {};
    MG.achClaimed = Object.assign({}, inAch, MG.achClaimed || {});
    var baseStats = {rolls:0,laps:0,spins:0,coinsEarned:0,chanceHits:0,fateHits:0,rewardHits:0};
    var inStats = Object.assign({}, baseStats, (o.stats && typeof o.stats==='object')?o.stats:{});
    MG.stats = Object.assign({}, baseStats, MG.stats || {});
    Object.keys(baseStats).forEach(function(k){ MG.stats[k] = Math.max(parseInt(MG.stats[k],10)||0, parseInt(inStats[k],10)||0); });
    var cloudLap = (typeof o.lastLap==='number' || (o.lastLap!=null && !isNaN(parseInt(o.lastLap,10)))) ? Math.max(0, parseInt(o.lastLap,10)||0) : null;
    if(trustCloudMG && cloudLap != null){
      MG.lastLap = cloudLap;
      if(MG.stats) MG.stats.laps = cloudLap;
      if(MG.tasks && typeof MG.tasks==='object') MG.tasks.laps = Math.max(parseInt(MG.tasks.laps,10)||0, 0);
    } else {
      MG.lastLap = Math.max((typeof MG.lastLap==='number'?MG.lastLap:(G.lap||0)), (cloudLap!=null?cloudLap:0), (G.lap||0));
      if(MG.stats) MG.stats.laps = Math.max(parseInt(MG.stats.laps,10)||0, (cloudLap!=null?cloudLap:0), (G.lap||0), (parseInt(MG.lastLap,10)||0));
    }
    // 舊雲端髒資料保護：本機已有進度時，雲端空殼/極低值不回寫覆蓋 coins/bank/laps
    if(!trustCloudMG && hasLocalMG && cloudLooksEmptyMG){
      // keep local as-is
    }
    var inRT = (o.rewardTotals && typeof o.rewardTotals === 'object') ? o.rewardTotals : {};
    MG.rewardTotals = Object.assign({}, EMPTY_REWARD_TOTALS, MG.rewardTotals || {});
    Object.keys(EMPTY_REWARD_TOTALS).forEach(function(k){ MG.rewardTotals[k] = Math.max(parseInt(MG.rewardTotals[k],10)||0, parseInt(inRT[k],10)||0); });
    MG.lastWheelResult = MG.lastWheelResult || o.lastWheelResult || '';
    var inSC = (o.signCheck && typeof o.signCheck === 'object') ? o.signCheck : null;
    if(inSC){
      MG.signCheck = MG.signCheck || {date:'',count:0};
      if(!MG.signCheck.date) MG.signCheck = inSC;
      else if(MG.signCheck.date === inSC.date) MG.signCheck.count = Math.max(parseInt(MG.signCheck.count,10)||0, parseInt(inSC.count,10)||0);
    }
    ensureRewardTotals_();
    MG.user = G.userId || MG.user;
    saveMG(); renderBar();
  }
  window.__applyMGPortableData = function(o){
    if(!o || typeof o !== 'object') return;
    // 直接套用（用於明確匯入）；雲端還原請用 mergeMGPortableData_
    MG.coins = parseInt(o.coins, 10) || 0;
    MG.bank = parseInt(o.bank, 10) || 0;
    MG.lastSign = o.lastSign || '';
    MG.lastSpin = o.lastSpin || '';
    MG.signStreak = parseInt(o.signStreak, 10) || 0;
    MG.tasks = (o.tasks && typeof o.tasks === 'object') ? o.tasks : {date:'',rolls:0,laps:0,spins:0,claimed:{}};
    if(!MG.tasks.claimed) MG.tasks.claimed = {};
    MG.achClaimed = (o.achClaimed && typeof o.achClaimed === 'object') ? o.achClaimed : {};
    MG.stats = Object.assign({rolls:0,laps:0,spins:0,coinsEarned:0,chanceHits:0,fateHits:0,rewardHits:0}, o.stats || {});
    MG.lastLap = (typeof o.lastLap === 'number') ? o.lastLap : (G.lap || 0);
    MG.rewardTotals = Object.assign({}, EMPTY_REWARD_TOTALS, (o.rewardTotals && typeof o.rewardTotals === 'object') ? o.rewardTotals : {});
    MG.lastWheelResult = o.lastWheelResult || '';
    MG.signCheck = (o.signCheck && typeof o.signCheck === 'object') ? o.signCheck : {date:'', count:0};
    ensureRewardTotals_();
    MG.user = G.userId || MG.user;
    saveMG(); renderBar();
  };
  window.__mergeMGPortableData = mergeMGPortableData_;
  window.saveMG = saveMG;
  MG.saveMG = saveMG;
  window.renderAll = renderAll;
  window.fetchBoardStateFromCloud_ = fetchBoardStateFromCloud_;
  window.applyCloudBoardState_ = applyCloudBoardState_;
  window.fetchCloudCoinsBank_ = fetchCloudCoinsBank_;
  window.MG = MG;

  console.log('MG v3.34 loaded');
})();


  function bgParseProfileUrlInput_(){
    var inp = document.getElementById('inp-profile-url');
    var msg = document.getElementById('bg-profile-url-msg');
    var raw = inp ? String(inp.value || '').trim() : '';
    if(!raw){
      if(msg) msg.textContent = '';
      return;
    }
    var m = raw.match(/profile\/(\d+)-([^\/?#]+)/i);
    if(!m){
      // 也支援只貼 UID-名稱
      m = raw.match(/(^|\s)(\d+)-([^\s/?#]+)/);
      if(m){ m = [m[0], m[2], m[3]]; }
    }
    if(!m){
      if(msg){ msg.style.color = '#ffb347'; msg.textContent = '未辨識到個人主頁網址，請確認格式（需包含 /profile/UID-名稱/）'; }
      return;
    }
    var uid = m[1];
    var name = m[2] || '';
    try{ name = decodeURIComponent(name.replace(/\+/g,' ')); }catch(e){ try{ name = decodeURIComponent(name); }catch(e2){} }
    name = name.replace(/\/$/, '').trim();
    var uidEl = document.getElementById('inp-uid');
    var idEl = document.getElementById('inp-id');
    if(uidEl) uidEl.value = uid;
    if(idEl && name) idEl.value = name;
    if(msg){ msg.style.color = '#8fd3ff'; msg.textContent = '已帶入：ID=' + (name||'(空)') + ' / UID=' + uid; }
  }
  window.bgParseProfileUrlInput_ = bgParseProfileUrlInput_;

