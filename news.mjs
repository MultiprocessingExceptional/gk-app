import {writeFileSync,readFileSync,readdirSync} from "node:fs";
const H="https://www.thehindu.com/";
const FEEDS=[["PIB","National","https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3&reg=3&lang=1"],["PIB","National","https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=1&reg=1&lang=1"],["PIB","National","https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3"],["PIB","National","https://pib.gov.in/RssMain.aspx?ModId=6&Lang=2&Regid=3"],["The Hindu","National",H+"news/national/feeder/default.rss"],["The Hindu","International",H+"news/international/feeder/default.rss"],["BBC News","International","https://feeds.bbci.co.uk/news/world/rss.xml"],["The Hindu","Sports",H+"sport/feeder/default.rss"],["The Hindu","Science and tech",H+"sci-tech/feeder/default.rss"]];
const KEYS={Schemes:/\b(scheme|yojana)\b/i,Appointments:/\b(appoint\w*|takes charge|sworn in|named as)\b/i,Awards:/\b(award\w*|prize|medal|honou?red)\b/i,Summits:/\b(summit|conference|conclave)\b/i,Books:/\b(book|memoir|novel|author)\b/i,Initiatives:/\b(mission|initiative|campaign|launche[sd])\b/i};
const clean=s=>(s||"").replace(/<!\[CDATA\[|\]\]>/g,"").replace(/&amp;/g,"&").replace(/&#0?39;|&apos;/g,"'").replace(/&quot;/g,'"').trim();
const tag=(x,t)=>clean(x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`))?.[1]);
const items=[],seen=new Set();
for(const [source,cat,url] of FEEDS){
  try{
    const r=await fetch(url,{headers:{"user-agent":"Mozilla/5.0 gk-app"},signal:AbortSignal.timeout(20000)});
    if(!r.ok)throw new Error(r.status);
    const found=((await r.text()).match(/<item[\s>][\s\S]*?<\/item>/g)||[]).slice(0,30);
    for(const x of found){
      const title=tag(x,"title"),link=tag(x,"link");
      if(!title||/[\u0900-\u097F]/.test(title)||!link.startsWith("http")||seen.has(link))continue;
      seen.add(link);
      const date=new Date(tag(x,"pubDate")||Date.now());
      items.push({title,link,source,date:isNaN(date)?new Date():date,image:x.match(/<(?:media:content|media:thumbnail|enclosure)[^>]*url="(https:[^"]+)"/)?.[1]||"",cats:/[\u0900-\u097F]/.test(title)?["Hindi"]:[cat,...Object.keys(KEYS).filter(k=>KEYS[k].test(title))]});
    }
    console.log(source,cat,found.length,"Hindi:",found.filter(i=>/[\u0900-\u097F]/.test(tag(i,"title"))).length,url);
  }catch(e){console.log("FAILED",source,cat,e.message)}
}
if(!items.length)throw new Error("No feed worked; keeping the old news");
items.sort((a,b)=>new Date(b.date)-new Date(a.date));
const byMonth={};
for(const x of items)(byMonth[new Date(x.date).toISOString().slice(0,7)]??=[]).push(x);
for(const [m,list] of Object.entries(byMonth)){
  let old=[];try{old=JSON.parse(readFileSync(`news-${m}.json`,"utf8")).items}catch{}
  const all=new Map([...old,...list].map(x=>[x.link,x]));
  writeFileSync(`news-${m}.json`,JSON.stringify({items:[...all.values()].sort((a,b)=>new Date(b.date)-new Date(a.date))}));
}
const months=readdirSync(".").map(f=>f.match(/^news-(\d{4}-\d{2})\.json$/)?.[1]).filter(Boolean).sort().reverse();
writeFileSync("news.json",JSON.stringify({updated:new Date(),months,items}));
