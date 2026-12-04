(()=>{'use strict';
const courses=window.ThaiNaviCourses;
const japanese=window.ThaiNaviJapaneseLearning;
let types=courses.types(window.ThaiNaviProfile.getProfile());
const $=id=>document.getElementById(id);const safe=t=>String(t??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const prefs=window.ThaiNaviPreferences;
const speech=window.ThaiNaviSpeech, speechPlayer=speech.createPlayer();
let speechCardKey='',speechMessage='';
let sourceItems=[],baseItems=[],serviceItems=[],all=[],current='words',language=prefs.language(),favorites=new Set(prefs.ids('kn_favorites')),learned=new Set(prefs.ids('kn_learned')),onlyFav=false,shown=[],at=0,quizAnswer=null,storageWarning=false,serviceScene='all',baseLoading=true,serviceLoading=true,baseError=false,serviceError=false;
let currentUnitId='',flowMode='learn',testSession=null,lastTestResult=null,reviewIds=null,flowNotice='';
const t=(ja,th)=>language==='ja'?ja:th;
const learning=window.ThaiNaviLearningSets.create({preferences:prefs,courses,onStorage:storageFeedback});
// Keep unchanged controls alive when focus/storage events refresh the page.
const markupCache=new WeakMap();
function updateMarkup(id,html){const node=$(id);if(markupCache.get(node)===html)return false;node.innerHTML=html;markupCache.set(node,html);return true;}

function storageFeedback(saved){if(!saved)storageWarning=true;$('storageNotice').hidden=!storageWarning;$('storageNotice').textContent=t('このブラウザでは保存できません。設定と学習記録は、このページを開いている間だけ保持されます。','브라우저가 저장을 허용하지 않습니다. 설정과 진도는 이 페이지가 열린 동안만 유지됩니다.');}
const pendingPersonalChanges=new Map();
function savedIds(key,fallback){
 let raw;try{raw=prefs.json(key,[...fallback],{fresh:true});}catch{raw=[...fallback];}
 const result=new Set(Array.isArray(raw)?raw.filter(id=>typeof id==='string'):fallback);
 for(const [id,enabled] of pendingPersonalChanges.get(key)||[])enabled?result.add(id):result.delete(id);
 return result;
}
function toggleSavedId(key,currentIds,id){
 const next=savedIds(key,currentIds),enabled=!currentIds.has(id);
 if(!pendingPersonalChanges.has(key))pendingPersonalChanges.set(key,new Map());
 pendingPersonalChanges.get(key).set(id,enabled);enabled?next.add(id):next.delete(id);
 const saved=prefs.set(key,JSON.stringify([...next]));if(saved)pendingPersonalChanges.delete(key);storageFeedback(saved);return next;
}
const kanaPractice=window.ThaiNaviKanaPractice.mount({preferences:prefs,reading:japanese,thaiCourse:window.ThaiNaviThaiPractice,wordsCourse:window.ThaiNaviJapaneseWordPractice,thaiWordsCourse:window.ThaiNaviThaiWordPractice,stopSpeech,onStorage:storageFeedback,play:(text,onStatus,locale='ja-JP')=>{stopSpeech();speechPlayer.play({text,locale,onStatus});}});
$('kanaOpen').onclick=()=>kanaPractice.open($('kanaOpen'));
function applyProfile(){
 const profile=window.ThaiNaviProfile.getProfile(),previousWork=types[4][0];
 types=courses.types(profile);
 if(previousWork!==types[4][0]&&['work','service'].includes(current)){current=types[4][0];at=0;serviceScene='all';onlyFav=false;$('onlyFav').classList.remove('selected');$('search').value='';}
 all=courses.project(sourceItems,profile);
 learning.setRows(all);
}
function renderSections(){return learning.batch(renderSectionsBody);}
function renderSectionsBody(){updateMarkup('sections',types.map(([key,ja,th,emoji,total])=>{const p=learning.progress(key,language);return `<button class="section ${current===key?'active':''}" data-section="${key}" aria-pressed="${current===key}"><span class="emoji">${emoji}</span><b>${language==='ja'?ja:th}</b><small>${total} ${language==='ja'?'項目':'항목'}${p.passed?` · ✓ ${p.percent}%`:''}</small></button>`;}).join(''));$('sections').querySelectorAll('button').forEach(b=>b.onclick=()=>{current=b.dataset.section;resetLearningFlow();clearBrowseFilters();renderSections();refresh();document.querySelector('#listTitle').scrollIntoView({behavior:'instant',block:'start'});});}
function inScene(x){return current!=='service'||serviceScene==='all'||x.scene===serviceScene;}
function hasBrowseFilters(){return Boolean($('search').value.trim()||onlyFav||(current==='service'&&serviceScene!=='all'));}
function clearBrowseFilters(){onlyFav=false;serviceScene='all';$('onlyFav').classList.remove('selected');$('search').value='';$('serviceScene').value='all';}
function resetLearningFlow(keepUnit=false){stopSpeech();flowMode='learn';testSession=null;lastTestResult=null;reviewIds=null;flowNotice='';at=0;if(!keepUnit)currentUnitId='';}
function getCurrentUnit(){
 const units=learning.units(current);if(!units.length)return null;
 let unit=units.find(x=>x.id===currentUnitId);
 if(!unit){const selections=prefs.json('kn_unit_selection_v1',{});const saved=selections&&typeof selections==='object'?selections[`${language}:${current}`]:null;unit=units.find(x=>x.id===saved)||units.find(x=>!learning.status(x,language).passed)||units[0];currentUnitId=unit.id;}
 return unit;
}
function selectLearningUnit(id){
 const unit=learning.units(current).find(x=>x.id===id);if(!unit)return;
 resetLearningFlow(true);currentUnitId=unit.id;clearBrowseFilters();
 const raw=prefs.json('kn_unit_selection_v1',{}),selections=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{};
 selections[`${language}:${current}`]=unit.id;storageFeedback(prefs.set('kn_unit_selection_v1',JSON.stringify(selections)));refresh();
}
function filtered(){
 const q=$('search').value.trim().toLocaleLowerCase();
 if(!hasBrowseFilters()){const unit=getCurrentUnit();return (unit?.rows||[]).filter(row=>!reviewIds||reviewIds.includes(row.id));}
 return all.filter(x=>x.type===current&&inScene(x)&&(!onlyFav||favorites.has(x.id))&&(!q||[japaneseText(x),x.th,x.thRoman,x.thKana,japanese.forItem(x)?.kana,japanese.forItem(x)?.roman,japanese.forItem(x)?.text,courses.context(x,language,'japanese'),courses.context(x,language,'thai'),...(window.ThaiWordGuide?.[x.id]?.[language==='ja'?'th':'ja']||[]).flat()].join(' ').toLocaleLowerCase().includes(q)));
}
function refresh(){return learning.batch(refreshBody);}
function refreshBody(){
 shown=filtered();if(at>=shown.length)at=Math.max(0,shown.length-1);
 $('listTitle').textContent=types.find(x=>x[0]===current)?.[language==='ja'?1:2];
 $('resultCount').textContent=hasBrowseFilters()?t(`${shown.length}件の検索結果`,`${shown.length} 개 검색 결과`):t(`全${types.find(x=>x[0]===current)?.[4]}項目`,`${types.find(x=>x[0]===current)?.[4]} 항목`);
 $('serviceTools').hidden=current!=='service';$('serviceReadingGuide').hidden=current!=='service'||language==='th';$('japaneseReadingGuide').hidden=true||language!=='th';$('onlyFav').setAttribute('aria-pressed',String(onlyFav));$('random').disabled=shown.length<2;
 if(flowMode==='learn')renderCard();renderLearningHub();renderProgress();
}
function renderLearningHub(){return learning.batch(renderLearningHubBody);}
function renderLearningHubBody(){
 const units=learning.units(current),unit=getCurrentUnit(),status=learning.status(unit,language),testing=flowMode!=='learn';
 $('studyWorkspace').hidden=testing;$('studyWorkspace').inert=testing;$('unitListDetails').hidden=testing;$('quizPanel').hidden=!testing;
 $('unitLabel').textContent=current==='words'?t('10語ずつ覚える','한 번에 단어 10개 학습'):t('10項目ずつ覚える','한 번에 문장 10개 학습');
 updateMarkup('unitSelect',units.map(x=>`<option value="${safe(x.id)}">${learning.status(x,language).passed?'✓ ':''}${t('セット','세트')} ${x.number} · ${x.start}–${x.end}</option>`).join(''));$('unitSelect').value=unit?.id||'';$('unitSelect').disabled=testing||!unit;
 const phase=flowMode==='result'&&lastTestResult?.wrongIds.length===0&&status.passed?2:flowMode==='learn'?0:1;
 updateMarkup('unitSteps',[t('1 見て覚える','1 보고 익히기'),t('2 テスト','2 테스트'),t('3 合格','3 통과')].map((label,index)=>`<li class="${phase===index?'active':index<phase?'done':''}"${phase===index?' aria-current="step"':''}>${label}</li>`).join(''));
 $('unitSummary').textContent=!unit?t('教材を読み込み中です…','교재를 불러오는 중…'):testing?t(`セット ${unit.number} · ${unit.total}項目`, `세트 ${unit.number} · ${unit.total} 항목`):hasBrowseFilters()?t('セット以外の単語も検索できます。','다른 세트의 단어도 검색할 수 있습니다'):status.passed?t(`✓ セット ${unit.number} 合格済み`,`✓ 세트 ${unit.number} 통과`):reviewIds?t(`復習 ${reviewIds.length}項目 · 正解済み ${status.correct}/${status.total}`,`복습 ${reviewIds.length} 항목 · 정답 ${status.correct}/${status.total}`):t(`見た ${status.seen}/${status.total} · 正解 ${status.correct}/${status.total}`,`학습 완료 ${status.seen}/${status.total} · 정답 ${status.correct}/${status.total}`);
 $('unitPrimary').hidden=testing;
 $('unitPrimary').disabled=!unit||(!hasBrowseFilters()&&!status.ready);
 $('unitPrimary').textContent=hasBrowseFilters()?t('このセットに戻る','이 세트로 돌아가기'):status.passed?t('もう一度テスト','다시 테스트'):status.correct?t('残りの単語をテスト','남은 단어 테스트'):status.ready?t('テストを始める','테스트 시작'):t(`${status.total-status.seen}項目を見たらテストへ`,`남은 학습 ${status.total-status.seen} 항목 학습 후 테스트`);
 $('unitNotice').textContent=flowNotice;$('unitNotice').hidden=!flowNotice;
 $('unitListTitle').textContent=t(`このセットの${unit?.total||0}項目・合格チェック`,`이 세트의 ${unit?.total||0} 항목 및 통과 여부`);
 if(!testing){updateMarkup('unitList',(unit?.rows||[]).map(row=>{const read=japanese.forItem(row),passed=status.passedIds.includes(row.id);return `<li><button type="button" data-study-id="${safe(row.id)}" class="${shown[at]?.id===row.id?'current':''}"><span class="unitCheck" aria-label="${passed?t('合格','통과'):t('未合格','미통과')}">${passed?'✓':'○'}</span><span class="unitItemWords"><span lang="ja">${safe(japaneseText(row))}</span><small lang="ja">${safe(read?.kana||'')} · ${safe(read?.roman||'')}</small><span lang="ko">${safe(row.th)}</span><span class="beginner-reading"><span class="beginner-native" lang="ja">${safe(row.thKana)}</span><span class="beginner-roman" lang="ko-Latn">${safe(row.thRoman)}</span></span>${false?`<span class="japaneseThaiHint beginner-reading" lang="ko">${thaiCueMarkup(read)}</span>`:''}</span></button></li>`;}).join(''));
 $('unitList').querySelectorAll('[data-study-id]').forEach(button=>button.onclick=()=>{clearBrowseFilters();reviewIds=null;shown=unit.rows.slice();at=Math.max(0,shown.findIndex(row=>row.id===button.dataset.studyId));refresh();$('card').scrollIntoView({behavior:'instant',block:'start'});});}
}
function japaneseText(row){return courses.japaneseText(row);}
function lessonContextHtml(row,side='japanese'){
 const context=courses.context(row,language,side);
 return context?`<span class="lessonContext" lang="${language==='ja'?'ja':'ko'}">${safe(context)}</span>`:'';
}
function showThaiHints(){return prefs.get('kn_jp_thai_hint')!=='off';}
function updateThaiHintVisibility(){
 const visible=showThaiHints();document.documentElement.classList.toggle('hideJapaneseThaiHints',!visible);
 const button=$('toggleJapaneseThaiHint');if(button){button.textContent=visible?'한글 읽기 숨기기':'한글 읽기 표시';button.setAttribute('aria-pressed',String(visible));}
}
function thaiCueMarkup(reading){
 let html='',lastKind='';
 for(const token of reading.tokens){
  if(['space','alternative','punctuation'].includes(token.kind)){html+=safe(token.text);lastKind=token.kind;continue;}
  if(html&&!['space','alternative','punctuation'].includes(lastKind))html+='<span aria-hidden="true">-</span><wbr>';
  html+=token.kind==='hold'?`<span class="thaiCueHold" lang="ja" title="다음 자음을 한 박자 길게 발음합니다.">${safe(token.text)}</span>`:`<span class="thaiCueToken">${safe(token.text)}${token.lengthLabel?`<small class="thaiCueLength">${safe(token.lengthLabel)}</small>`:''}</span>`;
  lastKind=token.kind;
 }
 return html;
}
function japaneseCoreReadingsHtml(row,compact=false){
 const reading=japanese.forItem(row);if(!reading||reading.unsupported.length)return '';
 return `<span class="jpCoreReadings${compact?' jpCoreReadingsCompact':''}" aria-label="読み方 / 읽는 법"><span class="jpKanaReading" lang="ja">${safe(reading.kana)}</span><span class="jpRomanReading" lang="ja-Latn">${safe(reading.roman)}</span></span>`;
}
function japaneseReadingHtml(row){
 const reading=japanese.forItem(row);if(!reading||reading.unsupported.length)return '';
 return japaneseCoreReadingsHtml(row);
 return `${japaneseCoreReadingsHtml(row)}<div class="jpReadingHeader"><span class="jpReadingLabel">한글 발음 참고</span><button type="button" class="jpHintToggle" id="toggleJapaneseThaiHint" aria-pressed="${showThaiHints()}">${showThaiHints()?'한글 읽기 숨기기':'한글 읽기 표시'}</button></div><div class="japaneseThaiHint jpThaiCardHint" lang="ko">${thaiCueMarkup(reading)}</div>${reading.flags.includes('blank')?'<p class="jpTemplateNote">…에 자신의 이름을 넣으세요</p>':''}`;
}

function guideEntries(r,target){
 const entries=window.ThaiWordGuide?.[r.id]?.[target]?.slice()||[];
 if(target==='ja'&&r.type==='words'&&entries.some(v=>!v[1]||!v[2])){
  const reading=japanese.forItem(r);return [[japaneseText(r),r.th,reading?.kana||r.jaHira||'']];
 }
 return entries;
}
function beginnerReading(target,text,reading){
 if(!reading)return '';
 if(target==='th'){
  const kana=window.ThaiBeginnerKana?.[text+'\n'+reading]||'';
  return `<span class="beginner-reading" lang="ja">${kana?`<span class="beginner-native">${safe(kana)}</span>`:''}<span class="beginner-roman" lang="ko-Latn">${safe(reading)}</span></span>`;
 }
 const result=japanese.transcribe(reading);
 return `<span class="beginner-reading"><span class="beginner-native" lang="ko">${''}</span><span class="beginner-roman" lang="ja-Latn">${result.unsupported.length?'':safe(result.roman)}</span><span class="beginner-kana" lang="ja">${safe(reading)}</span></span>`;
}
function beginnerMode(){return prefs.get('kn_beginner_readings_v1')!=='off';}
function updateBeginnerMode(){
 document.documentElement.classList.toggle('hideBeginnerReadings',!beginnerMode());
 const b=$('beginnerReadingToggle');if(b){b.textContent=beginnerMode()?t('読み方：表示中','읽는 법 표시'):t('読み方：非表示','읽는 법 숨김');b.setAttribute('aria-pressed',String(beginnerMode()));}
}
function sentencePracticeSource(r,target){return target==='th'?r.th:japaneseText(r).replace(/（[^）]*）/g,'');}
function sentencePracticeHtml(r,target,entries){
 if(r.type==='words'||!window.ThaiSentencePractice?.create(entries,sentencePracticeSource(r,target),()=>0))return '';
 return `<details class="wg-build"><summary>${t('文章を作る・穴埋め練習','문장 배열 및 빈칸 채우기')}</summary><div class="wg-build-body"></div></details>`;
}
// Example guides and legacy review records use the same pronunciation renderer.
let reviewLexicon;
function reviewReading(target,v){
 if(!reviewLexicon){reviewLexicon={th:new Map(),ja:new Map()};
  function add(lang,a){for(const x of a||[]){if(!x[0]||!x[1]||!x[2])continue;const list=reviewLexicon[lang].get(x[0])||[];if(!list.some(y=>y[1]===x[1]&&y[2]===x[2]))list.push(x);reviewLexicon[lang].set(x[0],list);}}
  for(const g of Object.values(window.ThaiWordGuide||{})){add('th',g.th);add('ja',g.ja);}
  for(const lang of ['th','ja'])for(const a of Object.values(window.ThaiExampleGuide?.[lang]||{}))add(lang,a);
  for(const r of sourceItems){const read=japanese.forItem(r);add('th',[[r.th,japaneseText(r),r.thRoman]]);if(read)add('ja',[[japaneseText(r),r.th,read.kana]]);}
 }
 const candidates=reviewLexicon[target].get(v[0])||[], exact=candidates.filter(x=>x[1]===v[1]);
 const readable=x=>target==='th'?Boolean(window.ThaiBeginnerKana?.[x[0]+'\n'+x[2]]):!japanese.transcribe(x[2]).unsupported.length;
 if(v[2]&&readable(v))return v;
 const choices=(exact.length?exact:candidates).filter(readable), readings=[...new Set(choices.map(x=>x[2]))];
 return readings.length===1?[v[0],v[1],readings[0]]:v;
}
function exampleGuideHtml(target,text,saved,exampleIndex){
 const a=window.ThaiExampleGuide?.[target]?.[text]||[];if(!a.length)return '';
 return `<details class="wg-example-details"><summary>${t('この例文の単語・読み方','예문의 단어와 읽는 법')}</summary><ul class="wg-list">${a.map((v,i)=>{const key=target+':'+v[0];return `<li class="wg-row"><div><button type="button" class="wg-word" lang="${target==='th'?'ko':target}" data-wg-speak="${safe(v[0])}">${safe(v[0])} ♪</button>${beginnerReading(target,v[0],v[2])}<span class="wg-meaning">${safe(v[1])}</span></div><button type="button" class="wg-save" data-wg-example="${exampleIndex}" data-wg-example-word="${i}" aria-pressed="${Boolean(saved[key])}" aria-label="${safe(v[0])} ${t('復習に追加・解除','복습 목록에 추가 또는 삭제')}">${saved[key]?'★':'☆'}</button></li>`;}).join('')}</ul></details>`;
}
function wordGuideHtml(r){
 const g=window.ThaiWordGuide?.[r.id];if(!g)return '';
 const target=language==='ja'?'th':'ja',locale=target==='th'?'ko-KR':'ja-JP';
 let entries=guideEntries(r,target);

 if(!entries.length)return '';
 const stored=prefs.json('kn_word_guide_review_v1',{}),saved=stored&&typeof stored==='object'&&!Array.isArray(stored)?stored:{};
 const review=Object.entries(saved).filter(([key,v])=>key.startsWith(target+':')&&Array.isArray(v));
 const row=(v,i)=>{const key=target+':'+v[0];return `<li class="wg-row"><div>${v[1]?`<button type="button" class="wg-word" lang="${target==='th'?'ko':target}" data-wg-speak="${safe(v[0])}" aria-label="${safe(v[0])} ${t('発音','듣기')}">${safe(v[0])} <span aria-hidden="true">♪</span></button>`:`<span class="wg-word" lang="${target==='th'?'ko':target}">${safe(v[0])}</span>`}${beginnerReading(target,v[0],v[2])}<span class="wg-meaning">${safe(v[1]||t('個別の意味は未確認','단어별 설명은 아직 없습니다'))}</span></div>${v[1]?`<button class="wg-save" type="button" data-wg-index="${i}" aria-pressed="${Boolean(saved[key])}" aria-label="${safe(v[0])} ${t('復習に追加・解除','복습 목록에 추가 또는 삭제')}">${saved[key]?'★':'☆'}</button>`:''}</li>`;};
 return `<section class="word-guide" aria-label="${t('単語・文法','단어와 문법')}"><details class="wg-details"><summary>${t('単語の意味・発音','단어의 뜻과 발음')} <span class="wg-count">${entries.length}</span></summary><p class="wg-hint">${t('語句を押すと発音。☆で復習に追加できます。カタカナは発音の目安です。音声も聞いてください。','단어를 누르면 발음을 들을 수 있습니다. ☆를 눌러 복습에 추가하세요.')}</p><ul class="wg-list">${entries.map(row).join('')}</ul>${(target==='th'?g.note:g.jaNote)?`<p class="wg-grammar">${safe(target==='th'?g.note:g.jaNote)}</p>`:''}${(target==='th'?g.examples:g.jaExamples)?.length?`<div class="wg-examples"><b>${t('応用例文','응용 예문')}</b>${(target==='th'?g.examples:g.jaExamples).map((v,i)=>`<div><button type="button" class="wg-word" lang="${target==='th'?'ko':target}" data-wg-speak="${safe(v[0])}">${safe(v[0])} ♪</button>${beginnerReading(target,v[0],v[2])}<span class="wg-meaning">${safe(v[1])}</span>${exampleGuideHtml(target,v[0],saved,i)}</div>`).join('')}</div>`:''}</details><details class="wg-review"><summary>${t('苦手な単語の復習','어려운 단어 복습')} <span class="wg-count">${review.length}</span></summary>${review.length?`<ul class="wg-list">${review.map(([key,original])=>{const v=reviewReading(target,original);return `<li class="wg-row"><div><button type="button" class="wg-word" lang="${target==='th'?'ko':target}" data-wg-speak="${safe(v[0])}">${safe(v[0])} ♪</button>${beginnerReading(target,v[0],v[2])}<details><summary class="wg-reveal">${t('意味を見る','뜻 보기')}</summary><span class="wg-meaning">${safe(v[1])}</span></details></div><button type="button" class="wg-save" data-wg-remove="${safe(key)}" aria-label="${t('復習から外す','복습 목록에서 삭제')}">×</button></li>`;}).join('')}</ul>`:`<p class="wg-hint">${t('☆を押した単語がここに表示されます。','☆를 누른 단어가 여기에 표시됩니다.')}</p>`}</details>${r.type!=='words'&&window.ThaiWordUnderstanding?.questions(entries,()=>0).length?`<details class="wg-mini"><summary>${t('単語の理解度チェック','단어 이해도 확인')}</summary><p class="wg-hint">${t('意味に合う語句を選びます。通常のテストとは別の練習です。','뜻에 맞는 단어를 고르세요. 정규 테스트와 별개의 연습입니다.')}</p><div class="wg-mini-body"><button type="button" class="wg-mini-start">${t('練習を始める','연습 시작')}</button></div></details>`:''}${sentencePracticeHtml(r,target,entries)}</section>`;
}
function bindWordGuide(r){
 const card=$('card'),locale=language==='ja'?'ko-KR':'ja-JP',target=language==='ja'?'th':'ja';
 if(!window.ThaiWordGuide?.[r.id])return;
 const entries=guideEntries(r,target);

 card.querySelectorAll('[data-wg-speak]').forEach(b=>b.onclick=()=>speak(target==='ja'?({'は':'わ','へ':'え','を':'お'}[b.dataset.wgSpeak]||b.dataset.wgSpeak):b.dataset.wgSpeak,locale,false));
 function change(key,v){const stored=prefs.json('kn_word_guide_review_v1',{}),saved=stored&&typeof stored==='object'&&!Array.isArray(stored)?{...stored}:{};if(saved[key])delete saved[key];else if(v)saved[key]=v;const opened=[...card.querySelectorAll('.word-guide > details, .wg-example-details')].map(d=>d.open);storageFeedback(prefs.set('kn_word_guide_review_v1',JSON.stringify(saved)));renderCard();card.querySelectorAll('.word-guide > details, .wg-example-details').forEach((d,i)=>d.open=opened[i]);}
 card.querySelectorAll('[data-wg-index]').forEach(b=>b.onclick=()=>{const v=entries[Number(b.dataset.wgIndex)];if(v?.[1])change(target+':'+v[0],v);});
 const examples=window.ThaiWordGuide[r.id][target==='th'?'examples':'jaExamples']||[];
 card.querySelectorAll('[data-wg-example]').forEach(b=>b.onclick=()=>{const e=examples[Number(b.dataset.wgExample)],v=window.ThaiExampleGuide?.[target]?.[e?.[0]]?.[Number(b.dataset.wgExampleWord)];if(v?.[1])change(target+':'+v[0],v);});
 card.querySelectorAll('[data-wg-remove]').forEach(b=>b.onclick=()=>change(b.dataset.wgRemove,null));
 const mini=card.querySelector('.wg-mini-body');
 if(mini&&!mini.dataset.bound){mini.dataset.bound='1';
  let qs=[],index=0,score=0;
  const start=()=>{qs=window.ThaiWordUnderstanding.questions(entries);index=0;score=0;show();};
  function show(){
   if(index>=qs.length){mini.innerHTML=`<p role="status">${t('結果','결과')} ${score} / ${qs.length}</p><button type="button" class="wg-mini-start">${t('もう一度','다시 연습')}</button>`;mini.querySelector('button').onclick=start;mini.querySelector('button').focus();return;}
   const q=qs[index];mini.innerHTML=`<p class="wg-mini-count">${index+1} / ${qs.length}</p><p class="wg-mini-question">${safe(q.answer[1])}</p><div class="wg-mini-options">${q.options.map((v,i)=>`<button type="button" lang="${target==='th'?'ko':target}" data-mini-option="${i}">${safe(v[0])}${beginnerReading(target,v[0],v[2])}</button>`).join('')}</div><p class="wg-mini-feedback" role="status"></p><button type="button" class="wg-mini-next" hidden>${t('次へ','다음')}</button>`;
   const buttons=[...mini.querySelectorAll('[data-mini-option]')],next=mini.querySelector('.wg-mini-next');
   buttons.forEach(b=>b.onclick=()=>{if(b.disabled)return;const correct=q.options[Number(b.dataset.miniOption)]===q.answer;if(correct)score++;buttons.forEach(c=>{c.disabled=true;if(q.options[Number(c.dataset.miniOption)]===q.answer)c.classList.add('wg-mini-correct');});if(!correct)b.classList.add('wg-mini-wrong');mini.querySelector('.wg-mini-feedback').innerHTML=`${correct?t('正解！','정답입니다!'):t('正解：','정답:')} ${safe(q.answer[0])}${beginnerReading(target,q.answer[0],q.answer[2])}`;next.hidden=false;next.focus();});
   next.onclick=()=>{index++;show();};buttons[0]?.focus();
  }
  mini.querySelector('.wg-mini-start').onclick=start;
 }

 const practice=card.querySelector('.wg-build'),body=practice?.querySelector('.wg-build-body');
 if(body&&!body.dataset.bound){
  body.dataset.bound='1';const api=window.ThaiSentencePractice,source=sentencePracticeSource(r,target),prompt=target==='th'?japaneseText(r):r.th;
  let mode='order',q,chosen=[],done=false,wrong=false,hint=false;
  function start(next=mode){mode=next;q=api.create(entries,source);chosen=[];done=false;wrong=false;hint=false;draw();}
  function draw(){
   if(!q)return;
   const word=v=>safe(v.text)+beginnerReading(target,v.text,v.reading),button=(v,act,disabled=false)=>`<button type="button" lang="${target==='th'?'ko':target}" data-build-${act}="${v.id}" ${disabled?'disabled':''}>${word(v)}</button>`;
   const display=mode==='order'?`<div class="wg-build-answer" aria-label="${t('選んだ語句','선택한 단어')}">${chosen.length?chosen.map(id=>button(q.tokens[id],'remove',done)).join(''):`<span>${t('語句を順番に選んでください','순서대로 단어를 선택하세요')}</span>`}</div><div class="wg-build-bank">${q.order.map(v=>button(v,'pick',done||chosen.includes(v.id))).join('')}</div>`:`<div class="wg-build-answer" lang="${target==='th'?'ko':target}">${q.tokens.map(v=>v.id===q.blank.id?`<span class="wg-build-blank">${done?word(q.blank):'＿＿＿'}</span>`:`<span>${word(v)}</span>`).join(' ')}</div><div class="wg-build-bank">${q.options.map(v=>button(v,'fill',done)).join('')}</div>`;
   body.innerHTML=`<p class="wg-hint">${t('教材の表現と同じ文章を作ります。別の自然な語順もあり得ます。','교재의 문장과 같은 순서로 연습합니다. 다른 자연스러운 어순도 있을 수 있습니다.')}</p><div class="wg-build-modes"><button type="button" data-build-mode="order" aria-pressed="${mode==='order'}">${t('並べ替え','단어 배열')}</button>${q.blank?`<button type="button" data-build-mode="blank" aria-pressed="${mode==='blank'}">${t('穴埋め','빈칸 채우기')}</button>`:''}</div><p class="wg-build-prompt">${safe(prompt)}</p>${display}<div class="wg-build-controls">${mode==='order'?`<button type="button" data-build-check ${done||chosen.length!==q.tokens.length?'disabled':''}>${t('答え合わせ','정답 확인')}</button><button type="button" data-build-clear ${done||!chosen.length?'disabled':''}>${t('やり直す','답 지우기')}</button>`:''}<button type="button" data-build-hint aria-expanded="${hint}">${t('ヒント','힌트')}</button><button type="button" data-build-retry>${t('もう一度','다시 연습')}</button></div>${hint?`<p class="wg-hint">${mode==='blank'?safe(q.blank.meaning):q.tokens.map(v=>safe(v.meaning)).join(' → ')}</p>`:''}<div role="status" class="wg-build-feedback">${done?`${t('教材の答え','교재의 정답')}：${safe(source)}${target==='th'?`<span class="beginner-reading"><span class="beginner-native">${safe(r.thKana)}</span><span class="beginner-roman">${safe(r.thRoman)}</span></span>`:japaneseCoreReadingsHtml(r,true)+`<span class="japaneseThaiHint beginner-reading">${thaiCueMarkup(japanese.forItem(r))}</span>`} <button type="button" data-build-speak>${t('発音を聞く','듣기')}</button>`:wrong?t('教材の答えとは違います。もう一度試してください。','교재의 문장과 다릅니다. 다시 시도하세요.') :''}</div>${done?`<p class="wg-build-success">${t('正解！','정답입니다!')}</p>`:''}`;
   const on=(sel,fn)=>body.querySelectorAll(sel).forEach(b=>b.onclick=()=>{if(!b.disabled)fn(b);});
   on('[data-build-mode]',b=>start(b.dataset.buildMode));on('[data-build-pick]',b=>{chosen.push(Number(b.dataset.buildPick));wrong=false;draw();});on('[data-build-remove]',b=>{chosen=chosen.filter(i=>i!==Number(b.dataset.buildRemove));wrong=false;draw();});
   on('[data-build-check]',()=>{done=api.matches(q,chosen);wrong=!done;draw();});on('[data-build-clear]',()=>{chosen=[];wrong=false;draw();});
   on('[data-build-fill]',b=>{done=Number(b.dataset.buildFill)===q.blank.id;wrong=!done;draw();});on('[data-build-hint]',()=>{hint=!hint;draw();});on('[data-build-retry]',()=>start());on('[data-build-speak]',()=>speak(source,locale,false));
  }
  // The source sentence is hidden while practicing; the original card returns on close.
  practice.addEventListener('toggle',()=>{if(practice.open){if(!q)start();practice.scrollIntoView({block:'nearest'});}});
  start();
 }

}

function renderCard(){
 let cardChanged=false;
 const r=shown[at];const nextSpeechKey=r?JSON.stringify([r.id,language,speech.textFor(r,'ja-JP'),r.th]):'';
 if(nextSpeechKey!==speechCardKey){if(!$('kanaDialog').open)stopSpeech();speechCardKey=nextSpeechKey;}
 ['favBtn','learned','prev','next'].forEach(id=>$(id).disabled=!r);
 if(!r){$('favBtn').textContent=t('☆ お気に入りに追加','☆ 즐겨찾기에 추가');$('favBtn').classList.remove('on');$('favBtn').setAttribute('aria-pressed','false');$('favBtn').setAttribute('aria-label',t('お気に入りに追加','즐겨찾기에 추가'));$('learned').textContent=t('○ 覚えた','○ 외웠어요');$('learned').setAttribute('aria-pressed','false');}
 if(current==='service'?serviceLoading:baseLoading){cardChanged=updateMarkup('card',`<div class="empty">${t('教材を読み込み中です…','교재를 불러오는 중…')}</div>`);return;}
 if(current==='service'?serviceError:baseError){cardChanged=updateMarkup('card',`<div class="empty">${t('この教材を読み込めませんでした。ページを再読み込みしてください。','교재를 불러오지 못했습니다. 페이지를 새로 고침하세요.')}</div>`);return;}
 if(!r){
  const hasQuery=Boolean($('search').value.trim());
  const message=hasQuery?t('一致する表現がありません。','검색어와 일치하는 단어나 문장이 없습니다.'):onlyFav?t('このテーマのお気に入りはまだありません。','이 주제의 즐겨찾기가 없습니다.'):t('表示できる表現がありません。','표시할 단어나 문장이 없습니다.');
  cardChanged=updateMarkup('card',`<div class="empty"><p>${message}</p>${hasQuery||onlyFav?`<button type="button" class="toolBtn" id="clearLessonFilter">${hasQuery?t('検索をクリア','검색어 지우기'):t('すべて表示','전체 보기')}</button>`:''}</div>`);
  if($('clearLessonFilter'))$('clearLessonFilter').onclick=()=>{if(hasQuery)$('search').value='';else{onlyFav=false;$('onlyFav').classList.remove('selected');}at=0;refresh();};
  return;
 }
 if(flowMode==='learn')learning.markSeen(r.id,language);
 const tag=language==='th'&&r.categoryTh?r.categoryTh:language==='ja'&&r.category&&!types.some(x=>x[0]===r.category)?r.category:types.find(x=>x[0]===current)?.[language==='ja'?1:2];
 const rowUnit=learning.units(current).find(unit=>unit.ids.includes(r.id));
 const checked=learning.status(rowUnit,language).passedIds.includes(r.id);
 const top=`<div class="cardTop"><span><span class="tag">${safe(tag)}</span>${checked?`<span class="unitPassedLabel">${t('✓ テスト合格','✓ 테스트 통과')}</span>`:''}</span><span class="count">${at+1} / ${shown.length}</span></div>`;
 if(language==='th'){
  cardChanged=updateMarkup('card',top+`<div class="langLabel">일본어</div><div class="phrase" lang="ja">${safe(japaneseText(r))}</div>${japaneseReadingHtml(r)}${lessonContextHtml(r)}<div class="row jpAudioActions"><button class="speak dark" data-speak="ja-JP">🔊 일본어 듣기</button><button class="toolBtn" id="slowBtn">천천히 듣기</button></div><div class="jpMeaning"><div class="langLabel">한국어 뜻</div><div class="phrase thai" lang="ko">${safe(r.th)}</div>${lessonContextHtml(r,'thai')}<div class="row" style="margin-top:12px"><button class="speak" data-speak="ko-KR">🔊 한국어 듣기</button></div></div>${wordGuideHtml(r)}<p class="note" id="voiceStatus" aria-live="polite"></p>`);
 }else{
  cardChanged=updateMarkup('card',top+`<div class="langLabel">日本語</div><div class="phrase" lang="ja">${safe(japaneseText(r))}</div>${japaneseCoreReadingsHtml(r)}${lessonContextHtml(r)}<div class="row" style="margin-top:15px"><button class="speak" data-speak="ja-JP">🔊 日本語</button></div><div class="separator"></div><div class="langLabel">韓国語</div><div class="phrase thai" lang="ko">${safe(r.th)}</div><div class="read beginner-reading"><span class="beginner-native" lang="ja">${safe(r.thKana)}</span><span class="beginner-roman" lang="ko-Latn">${safe(r.thRoman)}</span></div>${lessonContextHtml(r,'thai')}<div class="row" style="margin-top:15px"><button class="speak dark" data-speak="ko-KR">🔊 韓国語</button><button class="toolBtn" id="slowBtn">ゆっくり再生</button></div>${wordGuideHtml(r)}<p class="note" id="voiceStatus" aria-live="polite"></p>`);
 }
 if(false&&cardChanged&&r.type==='service'){
  const gender=window.ThaiNaviProfile.getProfile()?.gender;
  if(language==='ja'&&!['male','female'].includes(gender)){
   const formNote=document.createElement('p');formNote.className='serviceFormNote';
   formNote.textContent='韓国語の丁寧な語尾は、設定の性別を選ぶと表示されます。';$('voiceStatus').before(formNote);
  }
 }
 const supplement=language==='ja'?r.noteJa:r.noteTh;
 if(cardChanged&&supplement){const detail=document.createElement('details');detail.className='lessonSupplement';const summary=document.createElement('summary');summary.textContent=t('言葉の補足','이 단어 더 알아보기');const body=document.createElement('p');body.textContent=supplement;detail.append(summary,body);$('voiceStatus').before(detail);}
 bindWordGuide(r);
 $('voiceStatus').textContent=speechMessage;
 $('card').querySelectorAll('[data-speak]').forEach(b=>{b.dataset.utterance=speech.textFor(r,b.dataset.speak);b.onclick=()=>speak(b.dataset.utterance,b.dataset.speak,false);});
 const learningLocale=language==='th'?'ja-JP':'ko-KR';$('slowBtn').dataset.utterance=speech.textFor(r,learningLocale);$('slowBtn').onclick=()=>speak($('slowBtn').dataset.utterance,learningLocale,true);
 if($('toggleJapaneseThaiHint'))$('toggleJapaneseThaiHint').onclick=()=>{storageFeedback(prefs.set('kn_jp_thai_hint',showThaiHints()?'off':'on'));updateThaiHintVisibility();};
 updateThaiHintVisibility();
 $('favBtn').textContent=favorites.has(r.id)?t('★ お気に入り','★ 즐겨찾기'):t('☆ お気に入りに追加','☆ 즐겨찾기에 추가');$('favBtn').classList.toggle('on',favorites.has(r.id));$('favBtn').setAttribute('aria-pressed',String(favorites.has(r.id)));$('favBtn').setAttribute('aria-label',favorites.has(r.id)?t('お気に入りから外す','즐겨찾기에서 삭제'):t('お気に入りに追加','즐겨찾기에 추가'));$('learned').textContent=learned.has(r.id)?t('✓ 覚えた（自分用）','✓ 외웠어요 (개인 기록)'):t('○ 覚えた（自分用）','○ 외웠어요 (개인 기록)');$('learned').setAttribute('aria-pressed',String(learned.has(r.id)));$('prev').disabled=at===0;
 const last=at===shown.length-1,unit=getCurrentUnit(),status=learning.status(unit,language);
 $('next').disabled=last&&hasBrowseFilters();$('next').textContent=last&&!hasBrowseFilters()?(status.ready?t('テストへ →','테스트 →'):t('残りを覚える →','남은 단어 보기 →')):t('次へ →','다음 →');$('next').setAttribute('aria-label',$('next').textContent);
}
function renderProgress(){const p=learning.progress(current,language);$('progressText').textContent=t(`このテーマの完了率 ${p.percent}% · 合格 ${p.passed}/${p.total}`,`이 주제의 학습 진도 ${p.percent}% · 통과 ${p.passed}/${p.total}`);$('progressBar').style.width=`${p.percent}%`;$('courseProgressBar').setAttribute('aria-valuenow',String(p.percent));$('courseProgressBar').setAttribute('aria-label',t('このテーマの完了率','이 주제의 학습 진도'));$('stampCount').textContent=t(`スタンプ ${p.completedUnits}/${p.totalUnits}`,`스탬프 ${p.completedUnits}/${p.totalUnits}`);}
function stopSpeech(){speechPlayer.stop();speechMessage='';if($('voiceStatus'))$('voiceStatus').textContent='';if($('quizVoiceStatus'))$('quizVoiceStatus').textContent='';}
function speak(text,locale,slow){
 const cardKey=speechCardKey;
 speechPlayer.play({text,locale,slow,onStatus:status=>{
  if(cardKey!==speechCardKey)return;
  if(status.type==='loading'||status.type==='starting')speechMessage=t('音声を準備しています…','음성 준비 중…');
  else if(status.type==='unsupported')speechMessage=t('この端末は音声読み上げに対応していません。','이 기기는 음성 읽기를 지원하지 않습니다.');
  else if(status.type==='missing-voice')speechMessage=locale==='ko-KR'?t('韓国語音声を利用できません。端末の言語・音声設定を確認して、もう一度お試しください。','한국어 음성을 찾을 수 없습니다. 기기의 언어 및 음성 설정을 확인한 후 다시 시도하세요.'):t('日本語音声を利用できません。端末の言語・音声設定を確認して、もう一度お試しください。','일본어 음성을 찾을 수 없습니다. 기기의 언어 및 음성 설정을 확인하세요.');
  else if(status.type==='error')speechMessage=t('音声を再生できませんでした。もう一度押すか、端末の音声設定をご確認ください。','음성을 재생할 수 없습니다. 다시 누르거나 기기의 음성 설정을 확인하세요.');
  else if(status.type==='invalid-text')speechMessage=t('選択した言語と読み上げ原文が一致しないため、再生を停止しました。','선택한 언어와 읽을 원문이 일치하지 않아 재생을 중지했습니다.');
  else if(status.type==='empty')speechMessage=t('読み上げる文章がありません。','읽을 텍스트가 없습니다.');
  else if(status.type==='ended')speechMessage='';
  else speechMessage=slow?t('ゆっくり再生中…','느리게 재생 중…'):t('再生中…','재생 중…');
  if($('voiceStatus'))$('voiceStatus').textContent=speechMessage;
  if($('quizVoiceStatus'))$('quizVoiceStatus').textContent=speechMessage;
 }});
}
function nextQuestion(){
 const question=learning.question(testSession);
 if(!question){quizAnswer=null;$('quizQuestion').textContent=t('問題を準備できませんでした。「覚えるに戻る」からやり直してください。','문제를 준비하지 못했습니다. 학습 화면으로 돌아가 다시 시도하세요.');$('quizOptions').replaceChildren();$('quizMessage').textContent='';$('quizNext').disabled=true;return;}
 const {correct,options}=question;quizAnswer=correct.id;
 $('quizTitle').textContent=testSession.round==='retry'?t('残りの単語をテスト','남은 단어 테스트'):testSession.round==='review'?t('復習テスト','복습 테스트'):t('テスト','테스트');
 $('quizCounter').textContent=`${testSession.index+1} / ${testSession.total}`;
 $('quizQuestion').innerHTML=`<div class="langLabel">${language==='ja'?'韓国語を選んでください':'뜻에 맞는 일본어를 선택하세요'}</div><div class="phrase" lang="${language==='ja'?'ja':'ko'}" style="font-size:27px">${safe(language==='ja'?japaneseText(correct):correct.th)}</div>${language==='ja'?japaneseCoreReadingsHtml(correct,true)+lessonContextHtml(correct):`<span class="quizThaiRoman" lang="ko-Latn">${safe(correct.thRoman)}</span>`}${question.promptContext?`<span class="quizPromptContext">選ぶ韓国語：${safe(question.promptContext)}</span>`:''}`;
 $('quizOptions').innerHTML=options.map(x=>`<button type="button" data-answer="${safe(x.id)}">${language==='ja'?`<span class="quizThai" lang="ko">${safe(x.th)}</span><span class="quizThaiRoman" lang="ko-Latn">${safe(x.thRoman)}</span><span class="quizThaiKana" lang="ja">${safe(x.thKana)}</span>`:`<span class="quizJapanese" lang="ja">${safe(japaneseText(x))}</span>${japaneseCoreReadingsHtml(x,true)}${lessonContextHtml(x)}<span class="japaneseThaiHint quizThaiHint" lang="ko">${thaiCueMarkup(japanese.forItem(x))}</span>`}</button>`).join('');
 $('quizMessage').textContent='';$('quizFeedback').hidden=true;$('quizFeedback').replaceChildren();$('quizVoiceStatus').textContent='';$('quizNext').disabled=true;$('quizNext').textContent=testSession.index===testSession.total-1?t('結果を見る','결과 보기'):t('次の問題 →','다음 문제 →');
 $('quizOptions').querySelectorAll('button').forEach(b=>b.onclick=()=>{
  if(flowMode!=='test')return;
  const result=learning.answer(testSession,b.dataset.answer);if(!result.accepted)return;
  b.classList.add(result.correct?'correct':'wrong');$('quizOptions').querySelectorAll('button').forEach(c=>{c.disabled=true;if(c.dataset.answer===quizAnswer)c.classList.add('correct');});
  $('quizMessage').textContent=result.correct?t('正解！','정답입니다!'):t('この単語は、あとでもう一度。','이 단어는 다시 복습합니다.');
  $('quizFeedback').hidden=false;
  const read=japanese.forItem(correct),targetLocale=language==='ja'?'ko-KR':'ja-JP';
  $('quizFeedback').innerHTML=`<p class="feedbackPair"><span lang="ja">${safe(japaneseText(correct))}</span> — <span lang="ko">${safe(correct.th)}</span></p><div class="read">${safe(language==='ja'?`${correct.thKana} / ${correct.thRoman}`:`${read?.kana||''} / ${read?.roman||''}`)}</div>${false?`<span class="japaneseThaiHint beginner-reading" lang="ko">${thaiCueMarkup(read)}</span>`:''}<button type="button" class="speak" id="quizListen">${t('🔊 正しい発音を聞く','🔊 정답 듣기')}</button>`;
  $('quizListen').onclick=()=>speak(speech.textFor(correct,targetLocale),targetLocale,false);
  $('quizNext').disabled=false;renderProgress();
 });
}
function startLearningTest(){
 const unit=getCurrentUnit();if(!unit)return;
 if(hasBrowseFilters()){clearBrowseFilters();reviewIds=null;at=0;refresh();return;}
 const status=learning.status(unit,language);if(!status.ready){flowNotice=t('まず、このセットの単語をひと通り確認しましょう。','테스트 전에 이 세트의 모든 단어를 학습하세요.');refresh();return;}
 stopSpeech();testSession=learning.start(unit,language,{retry:status.correct>0&&!status.passed});
 if(!testSession){flowNotice=t('テストを準備できませんでした。教材を確認して、もう一度お試しください。','테스트를 준비하지 못했습니다. 교재를 확인하고 다시 시도하세요.');refresh();return;}
 flowMode='test';flowNotice='';lastTestResult=null;$('quizTask').hidden=false;$('quizResult').hidden=true;
 renderLearningHub();nextQuestion();$('quizPanel').scrollIntoView({behavior:'instant',block:'start'});
}
function returnToStudy(ids=null){
 stopSpeech();flowMode='learn';testSession=null;flowNotice='';clearBrowseFilters();reviewIds=Array.isArray(ids)&&ids.length?ids.slice():null;at=0;refresh();$('card').scrollIntoView({behavior:'instant',block:'start'});
}
function showLearningResult(){
 const result=learning.finish(testSession);if(!result?.complete)return;
 stopSpeech();lastTestResult=result;flowMode='result';renderLearningHub();renderProgress();renderSections();
 $('quizTask').hidden=true;$('quizResult').hidden=false;$('quizTitle').textContent=t('テスト結果','테스트 결과');$('quizCounter').textContent=`${result.score} / ${result.total}`;
 const allRight=result.wrongIds.length===0;
 $('resultStamp').hidden=!result.passed;$('resultStampText').textContent=t('合格','통과');
 $('resultTitle').textContent=allRight&&result.passed?t(`セット ${result.unit.number} 合格！`,`통과한 세트 ${result.unit.number}!`):result.passed?t('復習、お疲れさまでした','복습 완료'):t(`あと${result.remaining}項目で合格`,`${result.remaining}개 더 맞히면 통과`);
 $('resultSummary').textContent=result.passed?(allRight?t(`${result.unit.total}項目すべて正解。単語リストにチェックが付きました。`, `${result.unit.total}개 모두 정답, 통과 완료`):t(`今回は${result.score}/${result.total}正解。獲得済みのスタンプはそのまま残ります。`,`이번 정답 ${result.score}/${result.total} 개 · 기존 스탬프는 유지됩니다`)):t(`${result.score}/${result.total}正解。間違えた${result.wrongIds.length}項目を見直して、もう一度テストしましょう。`, `정답 ${result.score}/${result.total} 개 · 복습 ${result.wrongIds.length} 오답을 복습하고 다시 테스트`);
 const nextUnit=learning.units(current).find(unit=>unit.number>result.unit.number&&!learning.status(unit,language).passed)||learning.units(current).find(unit=>!learning.status(unit,language).passed);
 if(result.passed&&allRight){$('resultPrimary').textContent=nextUnit?t('次のセットへ →','다음 세트 →'):t('このテーマを復習する','이 주제 복습');$('resultPrimary').onclick=()=>{if(nextUnit){selectLearningUnit(nextUnit.id);$('learningHub').scrollIntoView({behavior:'instant',block:'start'});}else returnToStudy();};}
 else{$('resultPrimary').textContent=t('間違えた単語を覚える','틀린 단어 복습');$('resultPrimary').onclick=()=>returnToStudy(result.wrongIds);}
 $('resultSecondary').textContent=result.passed&&allRight?t('このセットを見直す','이 세트 복습'):t('もう一度テスト','다시 테스트');
 $('resultSecondary').onclick=()=>{if(result.passed&&allRight)returnToStudy();else startLearningTest();};
 $('resultTitle').focus({preventScroll:true});$('quizPanel').scrollIntoView({behavior:'instant',block:'start'});
}
function updateLanguage(){
 const isJa=language==='ja';document.documentElement.lang=language==='th'?'ko':'ja';updateThaiHintVisibility();
 $('kanaOpen').hidden=true;$('kanaEntryTitle').textContent=t('文字の読み書き（別練習）','문자 읽기와 쓰기 (별도 연습)');$('kanaEntrySubtitle').textContent=t('ハングルの読みテスト · 100語を書く','히라가나 · 가타카나 · 읽기 시험 · 100단어 쓰기');$('kanaEntryGlyph').textContent=isJa?'한':'あ';$('kanaEntryGlyph').lang=isJa?'ko':'ja';kanaPractice.setCourse(isJa?'thai':'japanese');kanaPractice.setLanguage(language);
 $('studyLanguages').setAttribute('aria-label',t('学ぶ言語','학습할 언어'));
 $('learnThai').setAttribute('aria-pressed',String(isJa));
 $('learnJapanese').setAttribute('aria-pressed',String(!isJa));
 $('heroTitle').innerHTML=t('韓国語を<span>、</span><br>暮らしの中へ。','일상 속<span>일본어</span><br>배우기');
 $('heroLead').innerHTML=t('ひとこと話せると、<br>旅も、仕事も、少し近くなる。','짧은 표현부터<br>일상과 업무에서 활용하세요');
 $('heroSub').textContent=t('ハングルが読めなくても、読み方と音声で会話を学べます。','일본어 문자를 아직 몰라도 읽는 법과 음성으로 회화를 배울 수 있어요');
 $('heroJump').textContent=t('学ぶテーマを選ぶ ↓','학습 주제 선택 ↓');
 $('editorialHero').dataset.country=isJa?'korea':'japan';
 $('editorialHero').setAttribute('aria-label',t('韓国語学習の入口','일본어 학습 시작'));
 const imagePath=isJa?'assets/seoul-skyline-photo.png':'assets/japan-fuji.jpg';
 if($('heroImage').getAttribute('src')!==imagePath)$('heroImage').src=imagePath;
 $('heroImage').alt=t('ソウルの街並みをイメージしたAI生成画像','일본 가와구치호와 후지산의 가을 풍경');
 $('heroCredit').innerHTML=isJa?'SEOUL · AI-GENERATED IMAGE':'JAPAN · LAKE KAWAGUCHI · Photo: <a href="https://commons.wikimedia.org/wiki/File:Lake_Kawaguchiko_and_Mount_Fuji_at_sunset_during_the_Momijigari_period.jpg" target="_blank" rel="noopener noreferrer">Moyan Brenn</a> / <a href="https://creativecommons.org/licenses/by/2.0/" target="_blank" rel="noopener noreferrer">CC BY 2.0</a> · cropped';
 const labels=[['selectTitle','今日は何を学ぶ？','오늘 무엇을 배울까요?'],['wordStat','基本単語','기본 단어'],['chatStat','日常チャット','일상 채팅'],['workStat','仕事の表現','업무 표현'],['onlyFav','☆ お気に入り','☆ 즐겨찾기'],['random','🔀 ランダムに1枚','🔀 무작위 선택'],['prev','← 前へ','← 이전'],['next','次へ →','다음 →'],['browseToolsTitle','単語を探す・お気に入り','단어 및 즐겨찾기 검색'],['selfCheckTitle','自分用の学習メモ','개인 학습 기록'],['selfCheckNote','このチェックは、テストの合格率には含めません。','이 표시는 테스트 합격에 포함되지 않습니다.']];
 labels.forEach(([id,ja,th])=>$(id).textContent=t(ja,th));
 const workType=types[4];$('workNumber').textContent=workType[4];$('workStat').textContent=workType[isJa?1:2];
 $('workCourseSummary').textContent=t(`仕事のコース：${workType[1]}（${workType[4]}文）`,`업무 교재: ${workType[2]} (${workType[4]} 문장)`);
 $('changeWorkCourse').textContent=t('仕事のコースを変更','업무 교재 변경');
 $('serviceSceneLabel').textContent=t('使う場面','상황');
 $('serviceScene').innerHTML=courses.scenes.map(([key,ja,th,count])=>`<option value="${key}">${safe(t(ja,th))} · ${count}</option>`).join('');$('serviceScene').value=serviceScene;
 $('readingGuideTitle').textContent=t('発音表記の見方','발음 표기 읽는 법');
 $('readingGuideBody').textContent=t('カタカナ・ローマ字は暫定の読み方です。実際の発音は韓国語音声で確認してください。','가타카나와 로마자는 임시 발음 표기입니다. 실제 발음은 한국어 음성으로 확인하세요.');
 $('servicePracticeNote').textContent=t('店員からお客様への表現です。金額・時間・店のルールは、ご自身の店に合わせてください。','직원이 고객에게 사용하는 표현입니다. 가격, 시간, 규칙은 매장에 맞게 바꾸세요.');
 $('search').placeholder=t('日本語・韓国語で検索','한국어・일본어 검색');$('search').setAttribute('aria-label',$('search').placeholder);
 $('prev').setAttribute('aria-label',t('前へ','이전'));$('next').setAttribute('aria-label',t('次へ','다음'));
 $('quizToggle').textContent=t('覚えるに戻る','학습으로 돌아가기');
 $('voiceHelpTitle').textContent=t('音声について','음성 안내');
 $('voiceHelp').textContent=t('端末の合成音声を使用します。対応する言語の音声が必要です。読み方やアクセントが不自然になる場合があります。','기기의 합성 음성을 사용합니다. 선택한 언어의 음성이 필요하며 일부 발음이 부자연스러울 수 있습니다.');
 $('siteFooter').textContent='KOREAN × JAPANESE NAVI · V65';updateBeginnerMode();const toggle=$('beginnerReadingToggle');if(toggle)toggle.onclick=()=>{const on=!beginnerMode();storageFeedback(prefs.set('kn_beginner_readings_v1',on?'on':'off'));if(on){storageFeedback(prefs.set('kn_jp_thai_hint','on'));updateThaiHintVisibility();}updateBeginnerMode();};
 window.ThaiNaviProfile.updateLanguage(language);storageFeedback(true);
}
function refreshLanguage(){return learning.batch(refreshLanguageBody);}
function refreshLanguageBody(){updateLanguage();renderSections();refresh();}
function refreshExternalLearning(){return learning.batch(refreshExternalLearningBody);}
function refreshExternalLearningBody(){
 favorites=savedIds('kn_favorites',favorites);learned=savedIds('kn_learned',learned);
 // Update progress without replacing the active question, answer buttons or
 // result. A foreground/background transition must not reset an in-flight test.
 renderProgress();renderSections();
 if(flowMode==='learn'){
  const selected=shown[at]?.id;shown=filtered();at=Math.max(0,shown.findIndex(row=>row.id===selected));
  renderCard();renderLearningHub();
 }
}
function chooseLanguage(value){if(language===value)return;kanaPractice.close();resetLearningFlow();clearBrowseFilters();language=value;storageFeedback(prefs.set('kn_language',language));refreshLanguage();}
$('learnThai').onclick=()=>chooseLanguage('ja');
$('learnJapanese').onclick=()=>chooseLanguage('th');
window.addEventListener('kn:profile-saved',event=>{if(language!==event.detail.language)kanaPractice.close();resetLearningFlow();clearBrowseFilters();language=event.detail.language;applyProfile();storageFeedback(event.detail.persisted);refreshLanguage();});
$('settingsButton').addEventListener('click',stopSpeech);
$('changeWorkCourse').onclick=()=>{stopSpeech();window.ThaiNaviProfile.openCourse();};
window.addEventListener('pagehide',stopSpeech);
window.addEventListener('storage',event=>{if(['kn_learning_sets_v1','kn_favorites','kn_learned'].includes(event.key))refreshExternalLearning();});
window.addEventListener('focus',refreshExternalLearning);
window.addEventListener('pageshow',event=>{if(event.persisted)refreshExternalLearning();});
$('unitSelect').onchange=()=>selectLearningUnit($('unitSelect').value);
$('unitPrimary').onclick=startLearningTest;
$('serviceScene').onchange=()=>{resetLearningFlow(true);serviceScene=$('serviceScene').value;refresh();};
$('search').addEventListener('input',()=>{resetLearningFlow(true);refresh();});
$('onlyFav').onclick=()=>{resetLearningFlow(true);onlyFav=!onlyFav;$('onlyFav').classList.toggle('selected',onlyFav);refresh();};
$('random').onclick=()=>{at=Math.floor(Math.random()*shown.length);refresh();};
$('prev').onclick=()=>{at=Math.max(0,at-1);refresh();};
$('next').onclick=()=>{
 if(flowMode!=='learn'||!shown.length)return;
 if(at<shown.length-1){at++;refresh();return;}
 if(hasBrowseFilters())return;
 const unit=getCurrentUnit(),status=learning.status(unit,language);
 if(status.ready){startLearningTest();return;}
 reviewIds=null;at=Math.max(0,unit.rows.findIndex(row=>!status.seenIds.includes(row.id)));refresh();
};
$('favBtn').onclick=()=>{const r=shown[at];if(!r)return;favorites=toggleSavedId('kn_favorites',favorites,r.id);refresh();};
$('learned').onclick=()=>{const r=shown[at];if(!r)return;learned=toggleSavedId('kn_learned',learned,r.id);refresh();};
$('quizToggle').onclick=()=>returnToStudy();
$('quizNext').onclick=()=>{if(flowMode!=='test'||!testSession?.answered)return;stopSpeech();if(testSession.complete){showLearningResult();return;}if(learning.next(testSession)){nextQuestion();$('quizQuestion').scrollIntoView({behavior:'instant',block:'start'});}};
updateLanguage();renderSections();refresh();
async function loadLessons(path){
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000);
 try{const response=await fetch(window.ThaiNaviUpdate?.assetURL(path)||path,{signal:controller.signal,cache:'no-cache'});if(!response.ok)throw Error('fetch');const data=await response.json();if(!Array.isArray(data.items))throw Error('data');return data.items;}
 finally{clearTimeout(timeout);}
}
async function loadCourse(path,isService){
 try{const items=await loadLessons(path);if(isService)serviceItems=items;else baseItems=items;}
 catch{if(isService)serviceError=true;else baseError=true;}
 finally{
  if(isService)serviceLoading=false;else baseLoading=false;
  sourceItems=[...baseItems,...serviceItems];reviewLexicon=null;applyProfile();
  if(flowMode==='learn')refreshLanguage();else{renderSections();renderLearningHub();renderProgress();}
 }
}
loadCourse('lessons.json?v=68',false);loadCourse('service-lessons.json?v=68',true);
})();
