import { z } from 'zod';
export function validate(schema, source='body') { return (req,res,next)=>{ const parsed=schema.safeParse(req[source]); if(!parsed.success) return res.status(400).json({error:'VALIDATION_ERROR',message:'Input tidak valid.',fields:parsed.error.issues.map(x=>({path:x.path.join('.'),message:x.message}))}); req.validated=parsed.data; next(); }; }
export function asyncRoute(fn){ return (req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next); }
export function requireString(max=200,min=1){return z.string().trim().min(min).max(max);}
export function noStore(req,res,next){res.setHeader('Cache-Control','no-store');next();}
export function errorHandler(err,req,res,next){ if(res.headersSent)return next(err); console.error(JSON.stringify({level:'error',requestId:req.id||null,message:err.message,stack:process.env.NODE_ENV==='production'?undefined:err.stack})); res.status(err.status||500).json({error:err.code||'INTERNAL_ERROR',message:err.status?err.message:'Terjadi kesalahan server.'}); }
