import {test} from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {cpSync,mkdtempSync,rmSync,writeFileSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import page from '../component/views/table.json' with {type:'json'}
import connector from '../component/connector/data.json' with {type:'json'}
import manifest from '../component/component.json' with {type:'json'}
import en from '../component/locales/en.json' with {type:'json'}
import zh from '../component/locales/zh-Hans.json' with {type:'json'}

const action=id=>page.actions.find(a=>a.id===id)
const op=id=>connector.operations.find(o=>o.id===id)
const flatten=items=>items.flatMap(x=>[x,...flatten(x.children??[])])
const controls=flatten(page.layout)
const result=id=>controls.find(x=>x.type==='result' && x.action===id)

test('Files and cell samples are the only automatic reads. Pasted data requires a button',()=>{
  assert.deepEqual(page.dataSources.map(s=>s.operation),['files','sample'])
  const source=page.dataSources[1]
  assert.equal(source.input.handle,'$state.handle')
  assert.deepEqual(source.input.params,{itemsKey:'rows'})
  assert.equal(page.state.handle,'')
  assert.deepEqual(op('sample').availability,['view'])
  assert.deepEqual(op('sample').output.properties.items,op('sample').output.properties.result.properties.rows)
  assert.deepEqual(controls.find(n=>n.type==='table').fields,['row','field','type','value'])
  for(const id of ['inspect','paste','convert','convert-text']){
    assert.deepEqual(op(id).effects,['read'])
    const input=action(id).input
    assert.equal(('handle' in input)!==('text' in input.params),true)
    for(const [key,value] of Object.entries(input.params)){
      assert.equal(value,'$state.'+key)
      assert(key in page.state)
      const control=controls.find(n=>n.id===key)
      assert(control)
      if(control.type==='picker')assert.deepEqual(control.options,op(id).input.properties.params.properties[key].enum)
    }
    for(const field of ['summary','warning','preview','statistics'])assert(result(id).fields.includes(field))
  }
})
test('Only a staged file can reach the single copy proposal',()=>{
  assert.deepEqual(connector.operations.filter(o=>!o.effects.includes('read')).map(o=>o.id),['save'])
  assert.deepEqual(op('save').effects,['create'])
  assert.deepEqual(action('save').input,{directory:'$data.files.directory',name:'$state.name',handle:'$result.file'})
  for(const [id,stage] of [['inspect','convert'],['paste','convert-text']]){
    assert.deepEqual(action(stage).input,{...action(id).input,name:'$state.name'})
    assert.deepEqual(op(stage).output.properties.file,op('save').input.properties.handle)
    assert.deepEqual(op(stage).output.properties.file.properties.kind.enum,['staged'])
    assert.equal(op(id).output.properties.file,undefined)
  }
  for(const id of ['save','receipt'])assert.deepEqual(result(id).fields,['name','status','digest'])
})
test('The local Chat skill names each authorized operation and explains confirmation and recovery',()=>{
  const skill=manifest.skills[0]
  const text=readFileSync(new URL('../component/'+skill.entry,import.meta.url),'utf8')
  assert.deepEqual(skill.requires,manifest.views[0].requires)
  for (const o of connector.operations.filter(o=>o.availability.includes('agent')))assert(text.includes(o.id))
  for (const term of ['local inference','Only after confirmation','Never overwrite','pending','digest','approval ID'])assert(text.includes(term))
})
test('Each control has matching English and Chinese text',()=>{
  assert.deepEqual(Object.keys(en).sort(),Object.keys(zh).sort())
  for(const match of JSON.stringify(page).matchAll(/@l10n:([\w.-]+)/g))assert(en[match[1]] && zh[match[1]])
  assert.match(zh['note.loss'],/单引号/)
  assert.match(en['note.loss'],/rejects null/)
})
test('Adding a partial third language leaves the fallback available',{skip:!process.env.AIDES_COMPONENT_CLI},t=>{
  const dir=mkdtempSync(join(tmpdir(),'data-tools-locales-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  cpSync(new URL('../component/',import.meta.url),dir,{recursive:true})
  writeFileSync(join(dir,'locales/fr.json'),JSON.stringify({'table.title':'Outils de données'}))
  const response=JSON.parse(execFileSync(process.execPath,[process.env.AIDES_COMPONENT_CLI,'locales',dir,'--json']))
  assert.equal(response.locales.coverage.fr.translated,1)
  assert(response.locales.coverage.fr.missing.includes('action.save'))
})

test('The Chat table selects only read-only file inspection metadata and sampled cell leaves',()=>{
  assert.equal(manifest.minAidesVersion,'0.8.3')
  assert.deepEqual(manifest.views[0].requires,['connector:data'])
  assert.deepEqual(page.chat,[{
    mode:'summary',connector:'data',operation:'inspect',layout:'table',
    fields:['result.format','result.summary','result.warning',
      'result.rows.row','result.rows.field','result.rows.type','result.rows.value']
  }])
  const inspect=op(page.chat[0].operation)
  assert.deepEqual(inspect.effects,['read'])
  assert.deepEqual(inspect.resources,['source'])
  assert(inspect.availability.includes('agent'))
  const labels=result('inspect').columns
  for(const path of page.chat[0].fields){
    const name=path.split('.').at(-1)
    const key=labels[name]?.label.slice('@l10n:'.length)??'field.'+name
    assert(en[key] && zh[key],key)
  }
  assert.match(en['column.warning'],/previewTruncated.*partial/)
  assert.match(zh['column.warning'],/previewTruncated.*截断/)
  assert.match(en['table.empty'],/No rows/)
  assert.match(zh['table.empty'],/没有可显示的行/)
})

test('Chat validation rejects a View-only read, undeclared output, automatic save and old hosts',
  {skip:!process.env.AIDES_COMPONENT_CLI},t=>{
    const dir=mkdtempSync(join(tmpdir(),'data-tools-chat-'))
    t.after(()=>rmSync(dir,{recursive:true,force:true}))
    cpSync(new URL('../component/',import.meta.url),dir,{recursive:true})
    const validate=()=>execFileSync(process.execPath,[process.env.AIDES_COMPONENT_CLI,'validate',dir,'--json'],{stdio:'pipe'})
    validate()
    for(const change of [{operation:'sample'},{fields:['result.rows.path']},{onOpen:'save'}]){
      const chat=[{...page.chat[0],...change}]
      writeFileSync(join(dir,'views/table.json'),JSON.stringify({...page,chat}))
      assert.throws(validate,e=>JSON.parse(e.stderr).field.includes('#/chat'))
    }
    writeFileSync(join(dir,'views/table.json'),JSON.stringify(page))
    writeFileSync(join(dir,'component.json'),JSON.stringify({...manifest,minAidesVersion:'0.8.2'}))
    assert.throws(validate,e=>JSON.parse(e.stderr).code==='version')
  })
