const cfg=window.SUPABASE_CONFIG||{},db=window.supabase?.createClient(cfg.url,cfg.anonKey);
const $=id=>document.getElementById(id),bucket='staff-avatars';
let profile=null,pendingPhoto=null,photoUrl='';
async function init(){
 if(!db){location.replace('index.html');return}
 const auth=await db.auth.getUser();
 if(auth.error||!auth.data.user){location.replace('index.html');return}
 const user=auth.data.user;
 const result=await db.from('staff_profiles').select('user_id,full_name,role,is_active,phone,address,avatar_url').eq('user_id',user.id).maybeSingle();
 if(result.error||!result.data?.is_active){await db.auth.signOut({scope:'local'});location.replace('index.html');return}
 profile=result.data;photoUrl=profile.avatar_url||'';
 $('profile-full-name').value=profile.full_name||'';$('profile-phone').value=profile.phone||'';$('profile-address').value=profile.address||'';
 if(photoUrl){const signed=await db.storage.from(bucket).createSignedUrl(photoUrl,3600);if(!signed.error)$('profile-avatar-preview').src=signed.data.signedUrl}
 $('profile-avatar-file').addEventListener('change',e=>{const file=e.target.files?.[0];if(!file)return;if(!['image/jpeg','image/png','image/webp','image/avif'].includes(file.type)||file.size>5*1024*1024){e.target.value='';$('profile-message').textContent='Choose a JPG, PNG, WEBP or AVIF image up to 5 MB.';return}pendingPhoto=file;$('profile-avatar-preview').src=URL.createObjectURL(file);$('profile-message').textContent='Photo selected. Save profile to upload it.'});
 $('staff-profile-form').addEventListener('submit',saveProfile);
}
async function saveProfile(e){
 e.preventDefault();const button=$('save-profile');button.disabled=true;button.textContent='Saving…';$('profile-message').textContent='';
 let newPath='';
 try{
  if(pendingPhoto){const ext=({ 'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/avif':'avif'})[pendingPhoto.type];newPath=profile.user_id+'/'+crypto.randomUUID()+'.'+ext;
   const upload=await db.storage.from(bucket).upload(newPath,pendingPhoto,{contentType:pendingPhoto.type,cacheControl:'3600',upsert:false});if(upload.error)throw upload.error;
  }
  const nextPath=newPath||photoUrl||null;
  const result=await db.rpc('update_my_staff_profile',{p_full_name:$('profile-full-name').value.trim(),p_phone:$('profile-phone').value.trim()||null,p_address:$('profile-address').value.trim()||null,p_avatar_url:nextPath});
  if(result.error)throw result.error;
  if(newPath&&photoUrl&&photoUrl!==newPath)await db.storage.from(bucket).remove([photoUrl]);
  photoUrl=nextPath||'';pendingPhoto=null;$('profile-avatar-file').value='';
  if(photoUrl){const signed=await db.storage.from(bucket).createSignedUrl(photoUrl,3600);if(!signed.error)$('profile-avatar-preview').src=signed.data.signedUrl}
  $('profile-message').textContent='Profile saved.';button.textContent='Saved';
 }catch(error){if(newPath)await db.storage.from(bucket).remove([newPath]);$('profile-message').textContent=error.message||'Could not save profile';button.textContent='Save profile'}
 finally{button.disabled=false;if(button.textContent==='Saving…')button.textContent='Save profile'}
}
document.addEventListener('DOMContentLoaded',init);