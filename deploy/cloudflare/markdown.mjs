import MarkdownIt from 'markdown-it';
import {imageId} from './media.mjs';

const md=new MarkdownIt({html:false,linkify:false,typographer:false,maxNesting:12});
md.validateLink=value=>{
  if(value.startsWith('#'))return /^#[a-zA-Z0-9_-]+$/.test(value);
  if(value.startsWith('/')&&!value.startsWith('//')&&!value.includes('\\'))return true;
  try {
    const url=new URL(value);
    return (url.protocol==='https:'||url.protocol==='http:')&&Boolean(url.hostname)&&!url.username&&!url.password;
  } catch {return false;}
};
const imgKey=src=>src?.startsWith('/media/')&&imageId.test(src.slice(7))?src.slice(7):null;
const text=(token)=>md.renderer.renderInlineAsText(token.children??[],md.options,{});
md.renderer.rules.image=(tokens,index)=>{
  const token=tokens[index],key=imgKey(token.attrGet('src')),alt=text(token);
  if(!key||!alt.trim()||alt.length>160)return md.utils.escapeHtml(alt);
  return '<img src="/media/'+key+'" alt="'+md.utils.escapeHtml(alt)+'" loading="lazy" decoding="async">';
};
export const markup=source=>md.render(source.slice(0,20000));

export function findInlineImages(source){
  const found=new Set();
  let errors=false;
  for(const block of md.parse(source,{})){
    for(const token of block.children??[]){
      if(token.type!=='image')continue;
      const key=imgKey(token.attrGet('src')),alt=text(token);
      if(!key||!alt.trim()||alt.length>160)errors=true;
      else found.add(key);
    }
  }
  return errors||found.size>12?null:[...found];
}
