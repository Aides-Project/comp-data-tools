import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { isAbsolute } from 'node:path'
import connector from '../component/connector/data.json' with {type:'json'}

const runner = process.env.AIDES_FORMAT_RUNNER
const live = (label, body) => test(label, {skip: !runner && 'Requires a development AidesFormatRunner'}, body)
const samples = {
  csv: '\uFEFFid;memo;amount;missing;when\r\n003;"书\n籍";99999999999999999999.123456789012345678901234;;2026-05-01T13:00:00+08:00\r\n',
  json: '[{"id":"003","amount":9007199254740993,"missing":null}]',
  xml: '<rows><row><id>003</id><memo>书 &amp; 画</memo></row></rows>',
  yaml: '- id: "003"\n  memo: 书\n  missing: null\n'
}

function run(source, params = {}, extensionName = null) {
  assert(isAbsolute(runner))
  const bytes = Buffer.isBuffer(source) ? source : Buffer.from(source)
  const header = Buffer.from(JSON.stringify({
    action: extensionName ? 'transform' : 'inspect', profile:'data', extensionName,
    hasSource: true, sizes:[bytes.length], params
  }))
  const size = Buffer.alloc(4)
  size.writeUInt32BE(header.length)
  const {status,stdout,stderr} = spawnSync(runner, [], {
    input:Buffer.concat([size,header,bytes]), timeout:15000, maxBuffer:6 << 20
  })
  assert.equal(status,0,stderr.toString())
  const end = stdout.readUInt32BE() + 4
  const response = JSON.parse(stdout.subarray(4,end))
  const output = stdout.subarray(end)
  assert.equal(output.length,response.size ?? 0)
  return {...response,output}
}

test('Each inspect entry has one input route and uses only the host data reader',()=>{
  for (const id of ['inspect','paste']) {
    const op = connector.operations.find(o=>o.id===id)
    assert.deepEqual(op.execution,{adapter:'host',version:1,capability:'format',action:'inspect',profile:{id:'data'}})
    assert.deepEqual(op.availability,['agent','view'])
    assert.deepEqual(op.effects,['read'])
    assert.equal('handle' in op.input.properties,id==='inspect')
    assert.equal('text' in op.input.properties.params.properties,id==='paste')
    assert.deepEqual(op.input.properties.params.properties.format.enum,['auto',...Object.keys(samples)])
  }
})

for (const [format,source] of Object.entries(samples)) live('Detect and explicitly parse '+format,()=>{
  const {result} = run(source)
  assert.equal(result.valid,true,result.summary)
  assert.equal(result.format,format)
  assert.equal(result.rows[0].value,'003')
  assert.deepEqual(run(source,{format}).result,result)
})
live('Reject malformed, unsafe and ambiguous input without affecting later reads',()=>{
  for (const [format,input] of [
    ['csv','a,a\n1,2'],['csv','a,b\n1,"open'],['csv',Buffer.from([255,254])],
    ['json','{"a":1,"a":2}'],['json','[{"k":[1]}]'],
    ['xml','<!DOCTYPE x [<!ENTITY e SYSTEM "https://example.invalid/">]><x><r><v>&e;</v></r></x>'],
    ['xml','<x><r id="1"><a>1</a></r></x>'],['xml','<x><r>text<a>1</a></r></x>'],
    ['yaml','id: !!python/object:example {}'],['yaml','a: &a [*a, *a]'],['yaml','v: *v']
  ]) {
    const {result} = run(input,{format})
    assert.equal(result.valid,false,String(input))
    assert(result.error && result.line >= 0 && result.column >= 0)
  }
  const issue = run('{"ok":1,\n"bad":}',{format:'json'}).result
  assert.equal(issue.line,2)
  assert(issue.column>0)
  assert.equal(run(samples.xml).result.valid,true)
})
