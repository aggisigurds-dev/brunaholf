'use strict';
const {handleAdmin}=require('./_kerfisleyfi');
exports.handler=event=>handleAdmin(event,{identity:require('./_vord').hver,store:require('./_kerfisleyfi-store')});
