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

live('Read back every format and preserve strings, offsets and decimal spelling',()=>{
  const expected=['003','书\n籍','99999999999999999999.123456789012345678901234','','2026-05-01T13:00:00+08:00']
  for(const target of ['json','yaml','xml','csv']) {
    const {result,output}=run(samples.csv,{},target)
    assert.equal(result.encoding,'UTF-8 BOM')
    assert.match(result.warning,/bomRemoved/)
    assert.equal(result.preview,output.toString())
    const table=run(output,{format:target}).result
    assert.equal(table.valid,true)
    assert.deepEqual(table.rows.map(cell=>cell.value),expected)
    assert(table.rows.every(cell=>cell.type==='string'))
    if(target==='json')assert.deepEqual(Object.values(JSON.parse(output)[0]),expected)
  }
  for(const target of ['json','yaml','xml']) {
    const {output}=run(samples.json,{},target)
    const rows=run(output,{format:target}).result.rows
    assert.equal(rows[1].value,'9007199254740993')
    assert.equal(rows[2].type,'null')
  }
})

live('Filter and stably sort before renaming, projecting and computing exact statistics',()=>{
  const input='id,x,y\n01,2.01,a\n02,100000000000000000.001,b\n03,-1,c\n04,2.01,d'
  const query={compare:'numeric',filterField:'x',filterOp:'gt',filterValue:'0',sortField:'x',
    direction:'desc',renameFrom:'x',renameTo:'cost',columns:'cost,id'}
  const {result,output}=run(input,query,'json')
  assert.equal(result.sourceCount,4)
  assert.equal(result.count,3)
  assert.equal(result.fields[0].sum,'100000000000000004.021')
  assert.equal(result.fields[0].distinct,2)
  assert.match(result.warning,/filtered/)
  assert.match(result.warning,/omittedColumns/)
  assert.deepEqual(JSON.parse(output).map(r=>r.id),['02','01','04'])
  assert.deepEqual(Object.keys(JSON.parse(output)[0]),['cost','id'])
  for(const params of [{...query,columns:'x'}, {...query,renameTo:'id'}, {...query,sortField:'y'}]){
    assert.equal(run(input,params).result.valid,false)
    assert.equal(run(input,params,'json').error,'invalid')
  }
})

live('CSV protects headers and cell prefixes, refuses null and empty exports',()=>{
  const values=['=2+2','+123','-45','@example','  =test','＠sum','\tstart','\nstart',-42]
  const source=JSON.stringify(values.map(v=>({'+key':v})))
  const {result,output}=run(source,{},'csv')
  assert.match(result.warning,/apostrophePrefix/)
  assert.match(result.warning,/typesToText/)
  const table=run(output,{format:'csv'}).result
  assert.equal(table.fields[0].name,"'+key")
  assert.deepEqual(table.rows.map(cell=>cell.value),values.map(v=>"'"+v))
  assert.equal(run(samples.json,{},'csv').error,'invalid')
  assert.equal(run(samples.json,{filterField:'id',filterValue:'none'},'json').error,'invalid')
})

live('Bounded input, cells, rows and preview',()=>{
  for(const source of [Buffer.alloc((4<<20)+1),'a,b\n'+('x'.repeat(65537))+',y','a,b\n'+'1,2\n'.repeat(10001)]){
    assert.equal(run(source,{format:'csv'}).error,'limit')
  }
  const table=run('a,b\n'+'1,2\n'.repeat(101)).result
  assert.equal(table.count,101)
  assert.equal(table.rows.length,200)
  assert.match(table.warning,/previewTruncated/)
})

live('Chat inspection applies selected columns before sampling, including empty and truncated cases', async()=>{
  const {default:cases}=await import('./fixtures/contracts-chat.json',{with:{type:'json'}})
  const source='id,score,hidden\n01,9,private\n'
  for(const {input,output} of cases.filter(c=>c.expect==='accept')){
    const response=run(source,input.params)
    assert.deepEqual(response.result,output.result)
    assert.equal(response.output.length,0)
    assert.doesNotMatch(JSON.stringify(response.result),/hidden|private/)
  }
  const large='id,score,hidden\n'+'01,9,private\n'.repeat(101)
  const {result,output}=run(large,{columns:'id'})
  assert.equal(result.count,101)
  assert.equal(result.rows.length,100)
  assert(result.rows.every(cell=>cell.field==='id'&&cell.value==='01'))
  assert.match(result.warning,/previewTruncated/)
  assert.equal(output.length,0)
  const clipped=run('id,hidden\n'+'x'.repeat(513)+',private',{columns:'id'}).result
  assert.match(clipped.warning,/previewTruncated/)
  assert.match(clipped.rows[0].value,/…$/)
  const missing=run(source,{columns:'unknown'}).result
  assert.equal(missing.valid,false)
  assert.deepEqual(missing.rows,[])
})
