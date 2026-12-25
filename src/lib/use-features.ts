"use client";
import { useEffect, useState } from "react";
export interface ConsoleFeatures { transfer:boolean; messages:boolean; insights:boolean; agents:boolean }
const none:ConsoleFeatures={transfer:false,messages:false,insights:false,agents:false};
let cached:Promise<ConsoleFeatures>|null=null;
function loadFeatures():Promise<ConsoleFeatures>{
  cached??=fetch("/api/features",{cache:"no-store"}).then(response=>response.ok?response.json():none).catch(()=>{cached=null;return none;});
  return cached;
}
export function useFeatures():ConsoleFeatures{
  const [features,setFeatures]=useState<ConsoleFeatures>(none);
  useEffect(()=>{let active=true;void loadFeatures().then(value=>{if(active)setFeatures(value);});return ()=>{active=false;};},[]);
  return features;
}
