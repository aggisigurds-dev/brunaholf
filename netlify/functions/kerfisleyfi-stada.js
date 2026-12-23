'use strict';
const {handleStatus}=require('./_kerfisleyfi');
exports.handler=event=>handleStatus(event,require('./_kerfisleyfi-store'));
