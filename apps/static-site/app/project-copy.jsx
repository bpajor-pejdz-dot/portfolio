"use client";

import {createContext,useContext,useEffect,useState} from "react";

const copiesContext=createContext({});

export function ProjectCopyProvider({enabled,children}){
  const [values,setValues]=useState({});
  useEffect(()=>{
    if(!enabled)return;
    const controller=new AbortController();
    fetch("/api/projects",{signal:controller.signal,credentials:"omit"})
      .then(result=>result.ok?result.json():[])
      .then(items=>{
        if(!Array.isArray(items)||controller.signal.aborted)return;
        setValues(Object.fromEntries(items.slice(0,42).filter(item=>item&&
          typeof item.path==="string"&&item.path.length<=90&&
          (item.managed===true? /^\/work\/[a-z0-9-]+\/$/.test(item.path):/^\/projects\/[a-z0-9-]+\/$/.test(item.path))&&
          typeof item.title==="string"&&item.title.length<=100&&
          typeof item.summary==="string"&&item.summary.length<=480).map(item=>[item.path,item])));
      }).catch(()=>{ /* The reviewed static projects remain available. */ });
    return ()=>controller.abort();
  },[enabled]);
  return <copiesContext.Provider value={enabled?values:{}}>{children}</copiesContext.Provider>;
}

export function useProjectCopy(){
  return useContext(copiesContext);
}

export function ProjectText({path,field,fallback}){
  return useProjectCopy()[path]?.[field]??fallback;
}


export function AddedProjectCards(){
  const projects=Object.values(useProjectCopy()).filter(project=>project.managed===true);
  return projects.map(project=><article className="project" key={project.path}>
    <div className="mono tagline">PERSONAL PROJECT</div>
    <h3><a href={project.path}>{project.title}</a></h3>
    <p>{project.summary}</p>
  </article>);
}
