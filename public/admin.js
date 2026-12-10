(async()=>{
 const $=id=>document.getElementById(id),err=$('error');
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 async function api(path,options={}){const r=await fetch('/api/'+path,{...options,headers:{'Content-Type':'application/json'}});const d=await r.json();if(!r.ok)throw Error(d.error||'Request failed');return d;}
 try{
  const data=await api('admin/overview'),c=data.counts;
  $('stats').innerHTML=[['TOTAL REPORTS',c.reports],['OPEN',c.open],['MATCHED',c.matched],['VERIFIED',c.verified],['RECOVERED',c.recovered]].map(x=>`<div class="card ops-stat"><strong>${esc(x[1])}</strong><span>${esc(x[0])}</span></div>`).join('');
  $('rows').innerHTML=data.recent.map(x=>`<tr><td>#${esc(x.id)}</td><td>${esc(x.type)}</td><td>${esc(x.title)}</td><td>${esc(x.category)}</td><td>${esc(x.location_name)}</td><td>${esc(x.status)}</td><td>${esc(new Date(x.created_at).toLocaleDateString())}</td><td><button class="btn btn-line" data-delete="${Number(x.id)}">Delete</button></td></tr>`).join('')||'<tr><td colspan="8">No reports yet.</td></tr>';
  $('matches').innerHTML=data.matches.map(x=>`<tr><td>#${esc(x.id)}</td><td>${esc(x.lost_title)}</td><td>${esc(x.found_title)}</td><td>${esc(x.status)}</td><td>${esc(x.score)}%</td><td><button class="btn btn-line" data-unmatch="${Number(x.id)}">Unmatch</button> <button class="btn btn-line" data-close="${Number(x.id)}">Force close</button></td></tr>`).join('')||'<tr><td colspan="6">No matches yet.</td></tr>';
  $('karma').innerHTML=data.karma.map(x=>`<div class="karma-row"><span>Campus helper #${esc(x.rank)}</span><strong>${esc(x.points)} pts</strong></div>`).join('')||'<p>No karma awarded yet.</p>';
  $('rows').addEventListener('click',async e=>{const b=e.target.closest('[data-delete]');if(!b)return;if(!confirm('Permanently delete this report and its photos?'))return;b.disabled=true;try{await api('admin/moderate',{method:'DELETE',body:JSON.stringify({report_id:Number(b.dataset.delete)})});location.reload();}catch(x){alert(x.message);b.disabled=false;}});
  $('matches').addEventListener('click',async e=>{const b=e.target.closest('[data-unmatch],[data-close]');if(!b)return;const action=b.dataset.close?'force_close':'unmatch';if(!confirm(action==='force_close'?'Force-close this case without recovery karma?':'Remove this suggested match?'))return;b.disabled=true;try{await api('admin/moderate',{method:'POST',body:JSON.stringify({match_id:Number(b.dataset.close||b.dataset.unmatch),action})});location.reload();}catch(x){alert(x.message);b.disabled=false;}});
 }catch(e){err.style.display='block';err.textContent=e.message;}
})();
