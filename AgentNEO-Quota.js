// AgentNEO quota panel v1.1.1. No hard-coded subscription URL, no cookies or MITM.
// Reads only the existing Proxy Group policy-path on this device.
(function () {
  "use strict";
  const KEY = "agentneo-quota-v1";
  const GROUP = "🚀 我的节点";
  const HOST = "www.neofeed.org";
  const GiB = 1073741824;
  let finished = false;
  function done(value) {
    if (!finished) { finished = true; $done(value); }
  }
  function pad(x) { return String(x).padStart(2, "0"); }
  function dt(ms,withYear) {
    const d = new Date(ms);
    if (!Number.isFinite(d.getTime())) return "未知";
    return (withYear?d.getFullYear()+"-":"")+pad(d.getMonth()+1)+"-"+pad(d.getDate())+" "+pad(d.getHours())+":"+pad(d.getMinutes());
  }
  function parse(raw) {
    if (typeof raw !== "string") throw Error("missing");
    const fields = {};
    raw.split(";").forEach(part => {
      const m = /^\s*(upload|download|total|expire)\s*=\s*(\d+)\s*$/i.exec(part);
      if (m) {
        const k=m[1].toLowerCase(), n=Number(m[2]);
        if (k in fields || !Number.isSafeInteger(n)) throw Error("invalid");
        fields[k]=n;
      }
    });
    if (!Number.isSafeInteger(fields.upload) || !Number.isSafeInteger(fields.download) ||
        !Number.isSafeInteger(fields.total) || fields.total<=0 ||
        !Number.isSafeInteger(fields.upload+fields.download)) throw Error("invalid");
    return {used:fields.upload+fields.download,total:fields.total,expire:fields.expire||0,at:Date.now()};
  }
  function format(x,stale) {
    const remaining=Math.max(0,x.total-x.used);
    const pct=x.used/x.total*100, remainingPct=remaining/x.total*100;
    const segments=8;
    const filled=x.used===0?0:x.used>=x.total?segments:Math.max(1,Math.min(segments-1,Math.round(pct/100*segments)));
    const progress=Array.from({length:segments},(_,i)=>i<filled?"●":"○").join("\u2009");
    const validReset=x.reset && Number.isFinite(Date.parse(x.reset.replace(" ","T")+"+08:00")) && Date.parse(x.reset.replace(" ","T")+"+08:00")>Date.now();
    const lines=[
      "剩余 "+(remaining/GiB).toFixed(2)+" GB · "+remainingPct.toFixed(1)+"%",
      "已用 "+(x.used/GiB).toFixed(2)+" / "+(x.total/GiB).toFixed(2)+" GB",
      progress+" "+pct.toFixed(1)+"%",
      ...(validReset ? ["流量重置 "+x.reset+(x.resetCached?"（上次）":"")] : ["重置时间 暂未获取"]),
      "套餐到期 "+(x.expire?dt(x.expire*1000,true):"未知"),
      (stale?"更新失败 · 上次 ":"更新 ")+dt(x.at,false)
    ];
    return {title:"AgentNEO 流量",content:lines.join("\n"),style:stale?"alert":(remainingPct<=5?"error":remainingPct<=20?"alert":"good")};
  }
  function fallback() {
    try {
      const x=JSON.parse($persistentStore.read(KEY)||"null");
      if(x && Number.isSafeInteger(x.used) && Number.isSafeInteger(x.total) && x.used>=0 && x.total>0 && Number.isFinite(x.at)) return done(format(x,true));
    } catch (_) {}
    done({title:"AgentNEO 流量",content:"暂时无法刷新，请检查订阅和网络。\n没有可用的历史数据。",style:"alert"});
  }
  function extract(content) {
    if(typeof content!=="string") return null;
    const list=content.split(/\r?\n/).filter(line=>line.split("=")[0].trim()===GROUP);
    if(list.length!==1) return null;
    const m=/(?:^|,)\s*policy-path\s*=\s*(?:"([^"]+)"|([^,\s]+))/i.exec(list[0].slice(list[0].indexOf("=")+1));
    if(!m) return null;
    const url=(m[1]||m[2]).trim();
    // Never send the subscription credential to a different host or follow redirects.
    if(!/^https:\/\/www\.neofeed\.org\/[A-Za-z0-9._~%\-/?=&+]+$/i.test(url)) return null;
    return url;
  }
  function labels(body) {
    if(typeof body!=="string") return {};
    const out={};
    for(const line of body.split(/\r?\n/)){
      const name=line.split("=",1)[0].trim();
      let m=/^流量重置\s*[:：]\s*(\d{4}-\d{2}-\d{2} \d{2}:\d{2})$/.exec(name);
      if(m && Number.isFinite(Date.parse(m[1].replace(" ","T")+"+08:00"))) out.reset=m[1];
      m=/^剩余流量\s*[:：]\s*(\d+(?:\.\d+)?)\s*G(?:B)?$/i.exec(name);
      if(m) out.remaining=Number(m[1]);
      m=/^套餐到期\s*[:：]\s*(\d{4}-\d{2}-\d{2} \d{2}:\d{2})$/.exec(name);
      if(m) out.expiry=m[1];
    }
    return out;
  }
  function handle(res,body,headOnly) {
    if(!res || res.status!==200 || !res.headers) return false;
    let raw=null;
    for(const k of Object.keys(res.headers)) if(k.toLowerCase()==="subscription-userinfo") raw=res.headers[k];
    try {
      const x=parse(raw), meta=labels(body);
      if(meta.reset) x.reset=meta.reset;
      else if(headOnly) {
        try {
          const cached=JSON.parse($persistentStore.read(KEY)||"null");
          if(cached && cached.reset && Date.parse(cached.reset.replace(" ","T")+"+08:00")>Date.now()) {
            x.reset=cached.reset; x.resetCached=true;
          }
        } catch (_) {}
      }
      // Do not confuse expiry with reset, and prioritize exact response-header bytes over rounded node labels.
      $persistentStore.write(JSON.stringify(x),KEY);
      done(format(x,false)); return true;
    } catch (_) {
      const meta=labels(body);
      if(!headOnly && Number.isFinite(meta.remaining)){
        done({title:"AgentNEO 流量",content:"剩余 "+meta.remaining.toFixed(2)+" GB（订阅节点名）\n总额度 / 已用 暂不可核验\n流量重置 "+(meta.reset||"未知")+"\n套餐到期 "+(meta.expiry||"未知"),style:"info"});
        return true;
      }
      return false;
    }
  }
  function refresh(url) {
    if(!url) return fallback();
    const opts={url,timeout:15,"auto-redirect":false,"auto-cookie":false};
    $httpClient.get(opts,(err,res,body)=>{
      if(!err && handle(res,body,false)) return;
      // In case the subscription body cannot be downloaded, the lighter HEAD still yields exact byte counts.
      $httpClient.head({url,timeout:10,"auto-redirect":false,"auto-cookie":false},(e,r)=>{
        if(e || !handle(r,null,true)) fallback();
      });
    });
  }
  try {
    $httpAPI("GET","/v1/profiles/section",{name:"Proxy Group"},(result)=>{
      try { refresh(extract(result && result.content)); } catch (_) {fallback();}
    });
    setTimeout(()=>{if(!finished) fallback();},28000);
  } catch (_) {fallback();}
})();
