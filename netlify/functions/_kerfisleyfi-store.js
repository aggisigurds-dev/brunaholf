'use strict';
const {sb}=require('./_bok');
const {UUID,PUBLIC}=require('./_kerfisleyfi');
const idFilter=id=>{if(!UUID.test(id))throw Error('invalid id');return 'id=eq.'+id};
module.exports={
  list:()=>sb('kerfisleyfi?select='+PUBLIC+'&order=created_at.desc&limit=1000'),
  byId:async id=>(await sb('kerfisleyfi?'+idFilter(id)+'&select=*&limit=1'))?.[0]||null,
  create:async row=>(await sb('kerfisleyfi',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(row)}))?.[0]||null,
  update:async(id,rev,patch)=>{
    if(!Number.isSafeInteger(rev)||rev<1)throw Error('invalid revision');
    return (await sb('kerfisleyfi?'+idFilter(id)+'&revision=eq.'+rev,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(patch)}))?.[0]||null;
  }
};
