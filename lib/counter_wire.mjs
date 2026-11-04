/* Executable host-model of the native five-byte AttoXP counter wire.
 * Actual actor authority is not established by this data-only class. */
const MAX=1000000,OPS=256,WIDTH=5;
function fail(reason){throw new TypeError('counter-wire: '+reason);}
export class CounterWire {
  #value=0;#revision=0;#lastRequest=0;#closed=false;
  snapshot(){return Object.freeze({value:this.#value,revision:this.#revision,
    lastRequest:this.#lastRequest,closed:this.#closed});}
  close(){this.#closed=true;}
  submit(input,expectedRevision,requestId){
    if(this.#closed)fail('scene closed');
    if(!(input instanceof Uint8Array) || input.byteLength===0 ||
       input.byteLength>OPS*WIDTH || input.byteLength%WIDTH!==0)
      fail('invalid byte and operation quota');
    if(!Number.isSafeInteger(expectedRevision) || expectedRevision!==this.#revision ||
       !Number.isSafeInteger(requestId) || requestId<=this.#lastRequest)
      fail('stale revision or replayed request');
    const owned=Buffer.from(input);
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
  if(!Array.isArray(operations) || operations.length===0 ||
     operations.length>OPS)fail('operation count');
  const descriptors=Object.getOwnPropertyDescriptors(operations);
  if(Object.keys(descriptors).length!==operations.length+1)
    fail('sparse/extended operation list');
  const data=Buffer.alloc(operations.length*WIDTH);
  for(let i=0;i<operations.length;i++){
    const d=descriptors[i];
    if(!d || !Object.hasOwn(d,'value') ||
       !Array.isArray(d.value) || d.value.length!==2)
      fail('operation must be [opcode,int32]');
    const [opcode,value]=d.value;
    if(!Number.isInteger(opcode) || opcode<1 || opcode>3 ||
       !Number.isInteger(value) || value < -2147483648 || value>2147483647 ||
       (opcode===3 && value!==0))fail('invalid opcode/operand');
    data[i*WIDTH]=opcode;
    data.writeInt32LE(value,i*WIDTH+1);
  }
  return data;
}
