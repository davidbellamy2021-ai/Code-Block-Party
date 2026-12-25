import {refreshCareer,serveCareer} from './mirror.mjs';
export default {
 async fetch(request,env) {
   if(new URL(request.url).pathname!=='/career-hub')return new Response('Not found',{status:404});
   return serveCareer(request,env);
 },
 async scheduled(controller,env,ctx){
   ctx.waitUntil(refreshCareer(env,controller.scheduledTime).then(stats=>console.log('Career mirror refresh',stats))
     .catch(error=>console.error('Career mirror refresh failed',error?.name||'Error',error?.status||'')));
 }
};
