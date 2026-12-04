(()=>{'use strict';
// Add future language pairs here, with their folder, storage key and labels.
const pairs={thai:{flag:'🇹🇭',name:'タイ語 / ภาษาไทย',foreign:'🇹🇭 タイ語を学ぶ',japanese:'🇯🇵 เรียนภาษาญี่ปุ่น',native:'th',folder:'',key:'tn_language'},korean:{flag:'🇰🇷',name:'韓国語 / 한국어',foreign:'🇰🇷 韓国語を学ぶ',japanese:'🇯🇵 일본어 배우기',native:'ko',folder:'korean/',key:'kn_language'}};
const current=document.documentElement.dataset.naviPair;const url=new URL(location.href);const requested=url.searchParams.get('study');
if(requested==='ja'||requested==='th'){try{localStorage.setItem(pairs[current].key,requested);}catch{}url.searchParams.delete('study');try{history.replaceState(history.state,'',url.href);}catch{}}
const select=document.getElementById('naviPairSelect'),nativeButtons=[document.getElementById('learnThai'),document.getElementById('learnJapanese')],remoteButtons=[document.getElementById('naviRemoteForeign'),document.getElementById('naviRemoteJapanese')];
Object.entries(pairs).forEach(([id,p])=>{const o=document.createElement('option');o.value=id;o.textContent=p.flag+' '+p.name;select.append(o);});
function render(){const p=pairs[select.value],local=select.value===current;nativeButtons.forEach(b=>b.hidden=!local);remoteButtons.forEach(b=>b.hidden=local);remoteButtons[0].textContent=p.foreign;remoteButtons[1].textContent=p.japanese;remoteButtons[1].lang=p.native;}
function reset(){select.value=current;render();}reset();select.addEventListener('change',render);window.addEventListener('pageshow',reset);
function navigate(direction){const quiz=document.getElementById('quizPanel'),task=document.getElementById('quizTask');if(document.querySelector('dialog[open],.wg-build[open]')||(quiz&&task&&!quiz.hidden&&!task.hidden)){if(!confirm('学習中の画面を閉じて言語を切り替えますか？ / Switch language?'))return;}const root=new URL(current==='thai'?'./':'../',location.href);const dest=new URL(pairs[select.value].folder+'index.html',root);dest.searchParams.set('study',direction);location.assign(dest.href);}
remoteButtons[0].addEventListener('click',()=>navigate('ja'));remoteButtons[1].addEventListener('click',()=>navigate('th'));
})();