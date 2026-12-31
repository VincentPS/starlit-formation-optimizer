// A formation as a short code. The input is the text the game stores its own saved sets in:
// "5_12f 3_4 -" for LR 12 with fire, R 4 and an empty place.
const prefix="SQT1-",alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const letters="fwidl",head=26;

function checksum(bits){
 let sum=2166136261;
 for(const bit of bits)sum=Math.imul(sum^bit,16777619);
 return (sum^sum>>>16)&0xffff;
}

export function encodeShare(text){
 const tokens=String(text).trim().split(/\s+/).filter(Boolean),bits=[];
 while(tokens.at(-1)==="-")tokens.pop();
 if(!tokens.length)return "";
 const put=(value,size,to=bits)=>{for(let i=size-1;i>=0;i--)to.push(value>>i&1)};
 for(const token of tokens){
   const [,rare,number,letter]=/^(\d)_(\d+)([fwidl])?$/.exec(token)||[];
   if(!rare){put(0,3);continue}
   if(+rare<1||+rare>7||+number>1023)throw Error("Unknown character "+token);
   put(+rare,3);put(+number,10);put(letter?1:0,1);
   if(letter)put(letters.indexOf(letter),3);
 }
 const all=[];put(tokens.length,10,all);put(checksum(bits),16,all);all.push(...bits);
 while(all.length%6)all.push(0);
 let code=prefix;
 for(let i=0;i<all.length;i+=6)code+=alphabet[parseInt(all.slice(i,i+6).join(""),2)];
 return code;
}

// Finds a code anywhere in the text, also when it was split over lines. Null when it is not complete.
export function decodeShare(input){
 const text=String(input).replace(/\s+/g,""),at=text.indexOf(prefix);
 if(at<0)return null;
 const bits=[];
 for(const c of text.slice(at+prefix.length)){
   const value=alphabet.indexOf(c);
   if(value<0)break;
   for(let i=5;i>=0;i--)bits.push(value>>i&1);
 }
 let pos=0;
 const take=size=>{
   if(pos+size>bits.length)throw Error("Too short");
   let value=0;while(size--)value=value*2+bits[pos++];
   return value;
 };
 try{
   const count=take(10),sum=take(16),tokens=[];
   for(let i=0;i<count;i++){
     const rare=take(3);
     if(!rare){tokens.push("-");continue}
     const number=take(10);
     tokens.push(rare+"_"+number+(take(1)?letters[take(3)]:""));
   }
   return count&&checksum(bits.slice(head,pos))===sum?tokens.join(" "):null;
 }catch{return null}
}
