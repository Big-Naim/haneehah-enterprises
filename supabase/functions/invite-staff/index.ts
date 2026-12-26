import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const corsHeaders = {"Access-Control-Allow-Origin":"https://haneehah-owner-portal.vercel.app","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...corsHeaders,"Content-Type":"application/json"}});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:corsHeaders});
 if(req.method!=="POST")return json({error:"Method not allowed."},405);
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!anon||!secret)return json({error:"Staff invitation service is not configured."},500);
 const auth=req.headers.get("Authorization")||"";if(!auth.startsWith("Bearer "))return json({error:"Sign in as the store owner first."},401);
 const caller=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:userData,error:userError}=await caller.auth.getUser();if(userError||!userData.user)return json({error:"Your session is invalid or expired."},401);
 const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:owner,error:ownerError}=await admin.from("staff_profiles").select("role,is_active").eq("user_id",userData.user.id).maybeSingle();
 if(ownerError||owner?.role!=="owner"||owner?.is_active!==true)return json({error:"Only the active store owner can invite staff."},403);
 let body:{email?:string;full_name?:string;role?:string};try{body=await req.json();}catch{return json({error:"Invalid request body."},400);}
 const email=(body.email||"").trim().toLowerCase(),name=(body.full_name||"").trim(),role=body.role||"";
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return json({error:"Enter a valid staff email address."},400);
 if(!name||name.length>120)return json({error:"Enter a staff member's name."},400);
 if(!["manager","orders_staff","inventory_staff","content_staff","finance_staff"].includes(role))return json({error:"Choose a valid staff role."},400);
 const {data:inv,error:inviteError}=await admin.auth.admin.inviteUserByEmail(email,{data:{full_name:name},redirectTo:"https://haneehah-owner-portal.vercel.app/accept-invite.html"});
 if(inviteError||!inv.user)return json({error:inviteError?.message||"Could not send invitation."},400);
 const {error:insertError}=await admin.from("staff_profiles").insert({user_id:inv.user.id,full_name:name,email,role,is_active:true,invited_by:userData.user.id});
 if(insertError){await admin.auth.admin.deleteUser(inv.user.id);return json({error:"Invitation rolled back: "+insertError.message},500);}
 await admin.from("activity_logs").insert({actor_id:userData.user.id,action:"staff.invited",entity_type:"staff_profile",entity_id:inv.user.id,details:{email,role,full_name:name}});
 return json({success:true,staff:{id:inv.user.id,email,full_name:name,role}},201);
});