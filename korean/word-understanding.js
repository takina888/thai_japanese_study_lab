(()=>{'use strict';
function questions(entries,random=Math.random){
 const unique=[];for(const v of entries||[]){if(Array.isArray(v)&&v[0]&&v[1]&&!unique.some(x=>x[0]===v[0]||x[1]===v[1]))unique.push(v);}
 const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
 return unique.length<2?[]:shuffle(unique).map(answer=>({answer,options:shuffle([answer,...shuffle(unique.filter(x=>x!==answer)).slice(0,2)])}));
}
window.ThaiWordUnderstanding={questions};
})();
;(()=>{'use strict';
// Build only from a complete source-matching segmentation. Punctuation and spacing are not tested.
const norm=s=>String(s??'').replace(/[\s、。！？?!…・／/,.〜～（）()：:「」]/gu,'');
function shuffle(a,random){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function create(entries,source,random=Math.random){
 if(!Array.isArray(entries)||entries.length<2||entries.length>10||/[.…〜～・／/]/u.test(source)||entries.some(v=>!Array.isArray(v)||!v[0]||!v[1]||!v[2]||!norm(v[0])))return null;
 if(norm(entries.map(v=>v[0]).join(''))!==norm(source))return null;
 const tokens=entries.map((v,i)=>({id:i,text:v[0],meaning:v[1],reading:v[2]}));
 if(new Set(tokens.map(v=>v.text)).size<2)return null;
 let order=shuffle(tokens,random);if(order.every((v,i)=>v.text===tokens[i].text)){const j=order.findIndex(v=>v.text!==order[0].text);[order[0],order[j]]=[order[j],order[0]];}
 // Prefer longer content words; do not target punctuation or common particles.
 const content=tokens.filter(v=>!['は','が','を','に','で','と','の','も','へ','ね','よ','か','ค่ะ','ครับ','คะ','นะ','ไหม','ๆ'].includes(v.text)&&tokens.filter(x=>x.text===v.text).length===1);
 const candidates=content.filter(v=>tokens.some(x=>x.text!==v.text&&x.meaning!==v.meaning));
 const blank=candidates.length?candidates[Math.floor(random()*candidates.length)]:null;
 const alternatives=[];if(blank)for(const v of shuffle(tokens,random)){if(v.text!==blank.text&&v.meaning!==blank.meaning&&!alternatives.some(x=>x.text===v.text))alternatives.push(v);}
 return {tokens,order,blank,options:blank?shuffle([blank,...alternatives.slice(0,2)],random):[]};
}
function matches(q,ids){return ids.length===q.tokens.length&&new Set(ids).size===ids.length&&ids.every((id,i)=>q.tokens[id]?.text===q.tokens[i].text);}
window.ThaiSentencePractice={create,matches};
})();
