/* Executable host-model of the native five-byte AttoXP counter wire.
 * Actual actor authority is not established by this data-only class. */
import {types} from 'node:util';
const MAX=1000000,OPS=256,WIDTH=5;
const BYTE_VIEW_PROTOTYPES=new Set([Buffer.prototype,Uint8Array.prototype]);
const INDEX=/^(0|[1-9][0-9]*)$/;
function fail(reason){throw new TypeError('counter-wire: '+reason);}
function denseArray(value,expectedLength,message){
  if(types.isProxy(value)||!Array.isArray(value)||
     Object.getPrototypeOf(value)!==Array.prototype||value.length!==expectedLength)
    fail(message);
  const ds=Object.getOwnPropertyDescriptors(value);
  const names=Reflect.ownKeys(ds);
  if(names.some(name=>typeof name!=='string')||
     names.length!==value.length+1||
     !Object.hasOwn(ds,'length')||!Object.hasOwn(ds.length,'value'))
    fail(message);
  for(let i=0;i<value.length;i++){
    const cell=ds[i];
    if(!cell||!Object.hasOwn(cell,'value')||!cell.enumerable)fail(message);
  }
  return ds;
}
export class CounterWire {
  #value=0;#revision=0;#lastRequest=0;#closed=false;
  snapshot(){return Object.freeze({value:this.#value,revision:this.#revision,
    lastRequest:this.#lastRequest,closed:this.#closed});}
  close(){this.#closed=true;}
  submit(input,expectedRevision,requestId){
    if(this.#closed)fail('scene closed');
    if(types.isProxy(input)||!ArrayBuffer.isView(input)||
       !BYTE_VIEW_PROTOTYPES.has(Object.getPrototypeOf(input)))
      fail('invalid byte and operation quota');
    const descriptors=Object.getOwnPropertyDescriptors(input);
    const names=Reflect.ownKeys(descriptors);
    const length=names.length;
    if(length===0||length>OPS*WIDTH||length%WIDTH!==0||
       names.some(name=>typeof name!=='string'||
         !INDEX.test(name)||Number(name)>=length))
      fail('invalid byte and operation quota');
    for(let i=0;i<length;i++){
      const cell=descriptors[i];
      if(!cell||!Object.hasOwn(cell,'value')||!cell.enumerable)
        fail('invalid byte and operation quota');
    }
    // Own-property validation above rules out shadowed accessors, so
    // reading buffer/byteOffset here cannot invoke caller code. Shared
    // storage is not a private snapshot: reject it outright.
    if(typeof SharedArrayBuffer!=='undefined' &&
       input.buffer instanceof SharedArrayBuffer)
      fail('invalid byte and operation quota');
    if(!Number.isSafeInteger(expectedRevision) || expectedRevision!==this.#revision ||
       !Number.isSafeInteger(requestId) || requestId<=this.#lastRequest)
      fail('stale revision or replayed request');
    const owned=Buffer.alloc(length);
    owned.set(new Uint8Array(input.buffer,input.byteOffset,length));
    let next=this.#value;
    for(let offset=0;offset<owned.length;offset+=WIDTH){
      const opcode=owned[offset];
      const arg=owned.readInt32LE(offset+1);
      if(opcode===1)next+=arg;
      else if(opcode===2)next=arg;
      else if(opcode===3 && arg===0)next=0;
      else fail('unknown opcode or nonzero reset');
      if(!Number.isSafeInteger(next) || next<-MAX || next>MAX)
        fail('counter quota');
    }
    /* All-or-nothing publication after the final operation validates. */
    this.#value=next;this.#revision++;this.#lastRequest=requestId;
    return this.snapshot();
  }
}
export function encodeCounterOps(operations){
  if(types.isProxy(operations)||!Array.isArray(operations)||
     Object.getPrototypeOf(operations)!==Array.prototype)
    fail('operation count');
  if(operations.length===0||operations.length>OPS)
    fail('operation count');
  const descriptors=denseArray(operations,operations.length,
    'sparse/extended operation list');
  const data=Buffer.alloc(operations.length*WIDTH);
  for(let i=0;i<operations.length;i++){
    const d=descriptors[i];
    if(!d||!Object.hasOwn(d,'value'))
      fail('operation must be [opcode,int32]');
    const item=d.value;
    if(types.isProxy(item)||!Array.isArray(item)||
       Object.getPrototypeOf(item)!==Array.prototype||item.length!==2)
      fail('operation must be [opcode,int32]');
    const tuple=denseArray(item,2,'operation must be [opcode,int32]');
    const opcode=tuple[0].value, value=tuple[1].value;
    if(!Number.isInteger(opcode) || opcode<1 || opcode>3 ||
       !Number.isInteger(value) || value < -2147483648 || value>2147483647 ||
       (opcode===3 && value!==0))fail('invalid opcode/operand');
    data[i*WIDTH]=opcode;
    data.writeInt32LE(value,i*WIDTH+1);
  }
  return data;
}
