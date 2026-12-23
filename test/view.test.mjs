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
