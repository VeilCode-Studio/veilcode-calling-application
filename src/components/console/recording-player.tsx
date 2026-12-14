"use client";
import {Badge} from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useEffect, useRef, useState } from "react";
import { BookmarkPlus, Clock3, Download, Pause, Play, RotateCcw, RotateCw, Trash2 } from "lucide-react";
import {Slider} from '@/components/ui/slider';
import { recordingAccessible } from "@/lib/review-validation";
import type { ReviewRecording, ReviewBookmark } from "@/lib/review-types";

export function RecordingPlayer({ recording, bookmarks, onBookmark, onDelete, enhanced=false }: {
  recording:ReviewRecording; bookmarks:ReviewBookmark[]; enhanced?:boolean;
  onBookmark?:(seconds:number) => void; onDelete?:() => Promise<void>;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing,setPlaying]=useState(false);
  const [position,setPosition]=useState(0);
  const [duration,setDuration]=useState(recording.duration);
  const [peaks,setPeaks]=useState<number[]>([]);
  const waveformRequested=useRef(false);
  const waveformAbort=useRef<AbortController|null>(null);
  const formatTime=(seconds:number)=>`${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`;
  useEffect(()=>()=>waveformAbort.current?.abort(),[]);
  async function loadWaveform(){
    if(waveformRequested.current||recording.duration>600)return;
    waveformRequested.current=true;const controller=new AbortController();waveformAbort.current=controller;
    let context:AudioContext|undefined;
    try{const response=await fetch(`/api/voice/recordings/${recording.sid}/media`,{signal:controller.signal});if(!response.ok||Number(response.headers.get('content-length'))>20000000)return;
      const bytes=await response.arrayBuffer();if(controller.signal.aborted||bytes.byteLength>20000000)return;
      context=new AudioContext();const buffer=await context.decodeAudioData(bytes);if(controller.signal.aborted)return;
      const channel=buffer.getChannelData(0),values=Array.from({length:96},(_,index)=>{const start=Math.floor(index*channel.length/96),end=Math.floor((index+1)*channel.length/96);let peak=0;for(let sample=start;sample<end;sample+=Math.max(1,Math.floor((end-start)/500)))peak=Math.max(peak,Math.abs(channel[sample]));return peak;});
      const highest=Math.max(...values,0.01);setPeaks(values.map(value=>value/highest));
    }catch{/* Playback remains available if waveform decoding is unsupported. */}finally{await context?.close().catch(()=>{});}
  }
  const [confirmDelete,setConfirmDelete] = useState(false);
  const [deleting,setDeleting] = useState(false);
  const [audioError,setAudioError] = useState(false);
  const [now,setNow] = useState(() => Date.now());
  useEffect(() => { const timer=window.setInterval(() => setNow(Date.now()),30000); return () => window.clearInterval(timer); },[]);
  const expired = Date.parse(recording.expiresAt) <= now;
  const playable = recordingAccessible(recording,now);
  const media = `/api/voice/recordings/${recording.sid}/media`;
  return <AlertDialog open={confirmDelete} onOpenChange={(open) => { if (!deleting) setConfirmDelete(open); }}><div className="review-recording">
    <div className="review-recording-meta"><Badge variant={recording.kind==='voicemail'?'info':'neutral'}>{recording.kind==='voicemail'?'Voicemail':'Call recording'}</Badge><strong>{recording.duration}s · {recording.channels === 2 ? "Two audio channels" : "Mono audio"}</strong><span>{recording.deletedAt ? "Deleted" : expired ? "Expired" : recording.status}</span></div>
    {playable && !deleting ? <>
      <audio ref={audio} controls={!enhanced} preload="none" src={media} onError={()=>setAudioError(true)} onPlay={()=>{setPlaying(true);if(enhanced)void loadWaveform();}} onPause={()=>setPlaying(false)} onEnded={()=>setPlaying(false)} onTimeUpdate={()=>setPosition(audio.current?.currentTime||0)} onLoadedMetadata={()=>{if(Number.isFinite(audio.current?.duration))setDuration(audio.current!.duration);}} aria-label={recording.kind==='voicemail'?'Voicemail playback':'Call recording playback'}/>
      {enhanced&&<><div className="history-audio-timeline">{peaks.length===0&&<p className="history-waveform-hint">Play to preview the audio waveform</p>}<div className="history-waveform" aria-hidden="true">{Array.from({length:96},(_,index)=><span key={index} data-played={duration>0&&index/96<position/duration} style={{height:peaks[index]===undefined?'3px':`${Math.max(5,peaks[index]*64)}px`}}/>)}</div><Slider aria-label="Recording position" min={0} max={Math.max(duration,1)} step={1} value={[position]} onValueChange={value=>{if(audio.current){audio.current.currentTime=value[0];setPosition(value[0]);}}}/><div className="history-audio-times"><span>{formatTime(position)}</span><span>{formatTime(duration)}</span></div></div>
      <div className="history-transport"><Button variant="ghost" size="icon" aria-label="Skip back 10 seconds" onClick={()=>{if(audio.current)audio.current.currentTime=Math.max(0,audio.current.currentTime-10);}}><RotateCcw size={23}/><span>10</span></Button><Button className="history-play" size="icon-lg" aria-label={playing?'Pause recording':'Play recording'} onClick={()=>{if(!audio.current)return;if(playing)audio.current.pause();else{setAudioError(false);void audio.current.play().catch(()=>setAudioError(true));}}}>{playing?<Pause size={25}/>:<Play size={25}/>}</Button><Button variant="ghost" size="icon" aria-label="Skip forward 10 seconds" onClick={()=>{if(audio.current)audio.current.currentTime=Math.min(duration,audio.current.currentTime+10);}}><RotateCw size={23}/><span>10</span></Button></div>
      </>}
      {audioError && <p role="alert">Audio could not be loaded. Refresh the recording or try again shortly.</p>}
      <div className="review-player-actions">
        <Label>Speed <Select defaultValue="1" onValueChange={value=>{if (audio.current) audio.current.playbackRate=Number(value);}}><SelectTrigger aria-label="Playback speed"><SelectValue/></SelectTrigger><SelectContent>{[0.75,1,1.25,1.5,2].map((speed) => <SelectItem key={speed} value={String(speed)}>{speed}×</SelectItem>)}</SelectContent></Select></Label>
        {onBookmark && <Button variant="ghost" type="button" className="review-small-button" onClick={() => onBookmark(Math.floor(audio.current?.currentTime || 0))}><BookmarkPlus size={15}/> Bookmark</Button>}
        <Button asChild variant="outline" className="review-small-button"><a href={`${media}?download=1`} download><Download size={15}/> Download</a></Button>
      </div>
      {bookmarks.length > 0 && <div className="review-timestamps">{bookmarks.map((bookmark) => <Button variant="ghost" type="button" key={bookmark.id} title={bookmark.note} onClick={() => { if (audio.current) audio.current.currentTime=bookmark.seconds; }}>{Math.floor(bookmark.seconds/60)}:{String(bookmark.seconds%60).padStart(2,"0")}</Button>)}</div>}
    </> : <p>{deleting ? "Deleting recording…" : recording.deletedAt ? "This audio has been deleted." : expired ? "This recording has reached its retention limit." : recording.status === "absent" ? "Twilio could not produce audio for this recording." : "Audio will be available after Twilio finishes processing it."}</p>}
    {!recording.deletedAt && !["in-progress","paused"].includes(recording.status) && <div className="review-recording-footer">
      <span><Clock3 size={14}/> Audio expires {new Date(recording.expiresAt).toLocaleDateString()}</span>
      {onDelete && <AlertDialogTrigger asChild><Button variant="ghost" type="button" className="review-delete-link" disabled={deleting}><Trash2 size={14}/> Delete recording</Button></AlertDialogTrigger>}
    </div>}
    <AlertDialogContent>
      <AlertDialogHeader><AlertDialogTitle>Delete this recording?</AlertDialogTitle>
        <AlertDialogDescription>This permanently deletes the audio from Twilio. Call notes and ratings will remain.</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter><AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
      <Button variant="destructive" type="button" disabled={deleting} onClick={async () => {
        audio.current?.pause(); setDeleting(true);
        try { await onDelete?.(); setConfirmDelete(false); } finally { setDeleting(false); }
      }}>{deleting ? "Deleting…" : "Delete recording"}</Button></AlertDialogFooter>
    </AlertDialogContent>
  </div></AlertDialog>;
}
