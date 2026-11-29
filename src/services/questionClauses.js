// Sentence boundaries also separate requests. Quoted text, brackets and numbers stay intact.
export function questionClauses(text,{keepQuestionMarks=false}={}) {
  text=String(text||'');
  const pairs={'“':'”','「':'」','『':'』','"':'"',"'":"'",'(' :')','（':'）','[':']','{':'}'},stack=[],parts=[];
  let start=0;
  for(let index=0;index<text.length;index++){
    const char=text[index];
    if(stack.at(-1)===char){stack.pop();continue;}
    if(pairs[char]){stack.push(pairs[char]);continue;}
    if(/[?!]/.test(char)&&/https?:\/\/[^\s，,；;？。！\n]*$/.test(text.slice(start,index)))continue;
    if(!stack.length&&/[，,；;？?。！!\n]/.test(char)&&!(char===','&&/\d/.test(text[index-1]||'')&&/\d/.test(text[index+1]||''))){parts.push(text.slice(start,index+(keepQuestionMarks&&/[？?]/.test(char)?1:0)).trim());start=index+1;}
  }
  parts.push(text.slice(start).trim());return parts.filter(Boolean);
}
