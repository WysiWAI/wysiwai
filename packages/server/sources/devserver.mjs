import http from 'node:http'
import {developmentURL} from '../policy.mjs'
export function devserver(target){
  const u=developmentURL(target)
  function request(req,local){
    const headers={...req.headers,host:u.host}
    if(headers.origin===local)headers.origin=u.origin
    if(u.hostname!=='127.0.0.1')delete headers.cookie
    return http.request({hostname:u.hostname,port:u.port||80,path:req.url,method:req.method,headers,agent:false})
  }
  return {kind:'devserver',host:u.host,identity:u.href,path:u.pathname+u.search+u.hash,
    handle(req,res,local,shell){
      const upstream=request(req,local)
      upstream.on('error',()=>{if(res.headersSent)res.destroy();else{res.statusCode=502;res.end()}})
      res.on('close',()=>upstream.destroy())
      upstream.on('response',r=>{
        const h={...r.headers}
        if(h.location){
          let next
          try{next=new URL(h.location,new URL(req.url,u))}
          catch{r.destroy();res.writeHead(502).end();return}
          if(next.origin!==u.origin){r.destroy();res.writeHead(403).end();return}
          h.location=local+next.pathname+next.search+next.hash
        }
        const isHtml=/^text\/html\b/i.test(String(h['content-type']||''))
        if(req.headers['sec-fetch-dest']==='iframe'||isHtml){
          delete h['x-frame-options']
          const policy=`frame-ancestors 'self' ${shell}`
          const csp=h['content-security-policy']
          if(!csp)h['content-security-policy']=policy
          else if(/frame-ancestors\b/i.test(csp))h['content-security-policy']=csp.replace(/frame-ancestors\s+[^;,]*/gi,policy)
          else h['content-security-policy']=csp.replace(/;?\s*$/,'; ')+policy
        }
        res.writeHead(r.statusCode,h)
        r.on('error',()=>res.destroy()).pipe(res)
      })
      req.pipe(upstream)
    },
    upgrade(req,socket,head,local){
      const up=request(req,local)
      up.on('error',()=>socket.destroy()).on('response',r=>{r.destroy();socket.destroy()})
      up.on('upgrade',(r,peer,rest)=>{
        const close=()=>{peer.destroy();socket.destroy()}
        for(const s of [peer,socket])s.on('error',close).on('close',close)
        const lines=Object.entries(r.headers).flatMap(([k,v])=>Array.isArray(v)?v.map(x=>k+': '+x):[k+': '+v])
        socket.write(['HTTP/1.1 101 Switching Protocols',...lines,'',''].join('\r\n'))
        if(rest.length)socket.write(rest)
        if(head.length)peer.write(head)
        socket.pipe(peer).pipe(socket)
      }).end()
    }
  }
}
