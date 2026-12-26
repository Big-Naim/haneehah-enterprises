const {url,anonKey}=window.SUPABASE_CONFIG;
const supabaseClient=window.supabase.createClient(url,anonKey);
const roles={
 manager:"Manager",orders_staff:"Order staff",inventory_staff:"Inventory staff",
 content_staff:"Content staff",finance_staff:"Finance staff",owner:"Owner"
};
const $=id=>document.getElementById(id);
const escapeText=value=>String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
let currentUser=null;
async function loadStaff(){
 $("staff-list").innerHTML='<tr><td colspan="5">Loading staff...</td></tr>';
 const {data,error}=await supabaseClient.from("staff_profiles").select("user_id,full_name,role,is_active,created_at").order("created_at",{ascending:false});
 if(error){$("staff-list-message").textContent=error.message;$("staff-list").innerHTML="";return;}
 if(!data?.length){$("staff-list").innerHTML='<tr><td colspan="5">No staff accounts yet.</td></tr>';return;}
 $("staff-list").innerHTML="";
 for(const profile of data){
  const tr=document.createElement("tr");
  const {data:userData}=await supabaseClient.auth.admin?.getUserById?.(profile.user_id)??{data:null};
  const email=userData?.user?.email||"Email available in Auth";
  tr.innerHTML=`<td>${escapeText(profile.full_name)}</td><td>${escapeText(email)}</td><td></td><td><span class="staff-status ${profile.is_active?"":"inactive"}">${profile.is_active?"Active":"Suspended"}</span></td><td></td>`;
  const roleCell=tr.children[2];
  const roleSelect=document.createElement("select");
  Object.entries(roles).filter(([key])=>key!=="owner").forEach(([key,label])=>{const option=document.createElement("option");option.value=key;option.textContent=label;roleSelect.append(option);});
  roleSelect.value=profile.role;roleSelect.disabled=profile.role==="owner";
  roleCell.append(roleSelect);
  const actions=tr.children[4];actions.className="staff-row-actions";
  const save=document.createElement("button");save.type="button";save.className="btn btn-outline btn-small";save.textContent="Save role";save.disabled=profile.role==="owner";
  save.addEventListener("click",async()=>{
   save.disabled=true;const {error}=await supabaseClient.from("staff_profiles").update({role:roleSelect.value,updated_at:new Date().toISOString()}).eq("user_id",profile.user_id);
   $("staff-list-message").textContent=error?error.message:"Staff role updated.";
   if(!error)await loadStaff();else save.disabled=false;
  });
  const toggle=document.createElement("button");toggle.type="button";toggle.className="btn btn-light btn-small";toggle.textContent=profile.is_active?"Suspend":"Reactivate";toggle.disabled=profile.role==="owner";
  toggle.addEventListener("click",async()=>{
   if(!confirm((profile.is_active?"Suspend":"Reactivate")+" access for "+profile.full_name+"?"))return;
   toggle.disabled=true;const {error}=await supabaseClient.from("staff_profiles").update({is_active:!profile.is_active,updated_at:new Date().toISOString()}).eq("user_id",profile.user_id);
   $("staff-list-message").textContent=error?error.message:"Staff access updated.";
   if(!error)await loadStaff();else toggle.disabled=false;
  });
  actions.append(save,toggle);$("staff-list").append(tr);
 }
}
async function init(){
 $("year").textContent=new Date().getFullYear();
 const {data:{user},error}=await supabaseClient.auth.getUser();
 if(error||!user){location.replace("index.html");return;}
 currentUser=user;
 const {data:profile}=await supabaseClient.from("staff_profiles").select("role,is_active").eq("user_id",user.id).maybeSingle();
 if(!profile||!profile.is_active||profile.role!=="owner"){$("staff-access-denied").hidden=false;return;}
 $("staff-content").hidden=false;await loadStaff();
 $("staff-refresh").addEventListener("click",loadStaff);
 $("staff-invite-form").addEventListener("submit",async event=>{
  event.preventDefault();const button=$("staff-invite-submit"),message=$("staff-invite-message");
  button.disabled=true;button.textContent="Sending...";
  const {data,error}=await supabaseClient.functions.invoke("invite-staff",{body:{email:$("staff-email").value.trim(),full_name:$("staff-name").value.trim(),role:$("staff-role").value}});
  if(error||data?.error){message.className="staff-note staff-error";message.textContent=data?.error||error.message;}
  else{message.className="staff-note staff-success";message.textContent="Invitation sent to "+data.staff.email+"."; $("staff-invite-form").reset();await loadStaff();}
  button.disabled=false;button.textContent="Send invitation";
 });
}
document.addEventListener("DOMContentLoaded",init);
