// In-memory cache and single-flight requests; shared only within one process.
export function createNewsService(provider,{ttlMs=300000,maxEntries=100,now=Date.now,sleep=ms=>new Promise(r=>setTimeout(r,ms))}={}){
  const cache=new Map(), pending=new Map();
  async function load(query,options={}){
    const key=JSON.stringify([query,options.maxRecords??50,options.timespan??'24h']);
    const old=cache.get(key);
    if(old&&now()-old.savedAt<ttlMs)return {...old.data,cacheStatus:'fresh'};
    if(pending.has(key))return pending.get(key);
    const task=(async()=>{
      try{
        let data;
        for(let attempt=0;;attempt++){
          try{data=await provider(query,options);break;}
          catch(error){
            if(error.status!==429||attempt>=1)throw error;
            const hint=error.retryAfter;
            const delay=hint==null?15000:/^\d+$/.test(hint)?Number(hint)*1000:Date.parse(hint)-now();
            if(Number.isFinite(delay)&&delay>60000)throw error;
            await sleep(Math.max(6000,Number.isFinite(delay)?delay:15000));
          }
        }
        cache.delete(key);cache.set(key,{data,savedAt:now()});
        while(cache.size>maxEntries)cache.delete(cache.keys().next().value);
        return {...data,cacheStatus:'miss'};
      }catch(error){
        if(old)return {...old.data,cacheStatus:'stale',savedAt:old.savedAt};
        throw error;
      }
    })();
    pending.set(key,task);
    try{return await task;}finally{pending.delete(key);}
  }
  return {load};
}
