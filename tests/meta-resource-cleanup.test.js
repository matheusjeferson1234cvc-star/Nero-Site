'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {clearResource}=require('../meta-resource-cleanup');
const C='123456789012345678',N='223456789012345678',M='323456789012345678';
test('limpeza remove apenas campo remoto com ID ainda igual, preservando configurações e fechamento',()=>{
 const current={autoLogChannelId:C,resultChannelId:N,reviewChannelId:N,lastClosedDay:'2026-12-30',bannerUrl:'https://example.org/banner.gif',participantRoles:[C,N],panel:{channelId:N,messageId:M}};
 const r=clearResource(current,{field:'autoLogChannelId',resourceId:C});
 assert.equal(r.changed,true);assert.deepEqual(r.config,{...current,autoLogChannelId:null});assert.equal(current.autoLogChannelId,C);
 assert.deepEqual(clearResource({...current,autoLogChannelId:N},{field:'autoLogChannelId',resourceId:C}),{changed:false});
 const role=clearResource(current,{field:'participantRoles',resourceId:C});
 assert.deepEqual(role.config.participantRoles,[N]);
});
test('mensagem removida mantém canal; alteração concorrente não é sobrescrita',()=>{
 const current={panel:{channelId:C,messageId:M}};
 assert.deepEqual(clearResource(current,{field:'panelMessageId',channelId:C,resourceId:M}).config.panel,{channelId:C,messageId:null});
 assert.deepEqual(clearResource(current,{field:'panelMessageId',channelId:N,resourceId:M}),{changed:false});
 assert.equal(clearResource(current,{field:'panelChannelId',resourceId:C}).config.panel,null);
 assert.equal(clearResource(current,{field:'lastClosedDay',resourceId:C}).invalid,true);
});
