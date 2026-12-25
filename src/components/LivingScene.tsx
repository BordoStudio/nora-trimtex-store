"use client";

import { useEffect, useRef } from "react";

/**
 * Moves real pictures like cloth in a draught, and lights them with a lamp that follows the pointer.
 * Form comes from relief maps made with Depth-Anything-V2 (R,G normal, B depth; see web3d-recipes/relight-photo). Each layer is an ordinary <img> that CSS lays out;
 * once WebGL is ready a canvas draws the same pictures in the same places with wind applied.
 * Without WebGL, or with reduced motion, the plain images simply stay.
 */
export type SceneMotion = "still" | "drape" | "window" | "hem" | "tassel" | "row" | "strip" | "knot";
export type SceneLayer = { src: string; srcSet?: string; sizes?: string; motion: SceneMotion; relief?: string; className?: string; alt?: string };

const motions: SceneMotion[] = ["still", "drape", "window", "hem", "tassel", "row", "strip", "knot"];

const vertex = `#version 300 es
in vec2 corner; uniform vec4 box; uniform vec2 view; out vec2 local;
void main(){ local=corner; vec2 p=(box.xy+corner*box.zw)/view; gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0.,1.); }`;

const fragment = `#version 300 es
precision highp float;
in vec2 local; out vec4 color;
uniform sampler2D now; uniform sampler2D before; uniform sampler2D relief; uniform float blend; uniform float shaped;
uniform vec4 fit;      // image uv = local*fit.zw + fit.xy
uniform float t; uniform float wind; uniform float swing; uniform float aspect;
uniform vec3 lamp;     // image uv (y down) and brightness
uniform vec2 look;     // small sideways glance, for depth parallax
uniform int motion;

float wave(float x,float y){
  return sin(x*8.-t*1.05+y*1.3)+.55*sin(x*15.+1.7-t*1.6+y*2.1)+.3*sin(x*27.-t*2.3+y*3.);
}
float slope(float x,float y){
  return cos(x*8.-t*1.05+y*1.3)+.55*cos(x*15.+1.7-t*1.6+y*2.1)+.25*cos(x*27.-t*2.3+y*3.);
}
// where this point of the picture has moved, and how far the surface has turned (z)
vec3 moved(vec2 uv,float cell){
  float x=uv.x,y=uv.y; vec3 d=vec3(0.);
  if(motion==1){
    float a=.35+.65*y; d.x=.017*wind*a*wave(x,y); d.z=.42*wind*a*slope(x,y);
  } else if(motion==2){
    float tie=.585;
    if(y<tie){
      float e=sin(3.14159*clamp(y/tie,0.,1.)); float free=smoothstep(.70,.24,x);
      d.x=-.032*wind*e*free*(.75+.6*sin(t*.95-y*4.))+.0042*wind*e*wave(x*1.6,y); d.z=.30*wind*e*slope(x*1.6,y);
    } else {
      float q=(y-tie)/(1.-tie);
      d.x=.034*wind*pow(q,1.5)*sin(t*.9-q*1.3)+.005*wind*q*wave(x*1.6,y); d.z=.28*wind*q*slope(x*1.6,y);
    }
  } else if(motion==3){
    float line=.507+.267*x; float a=smoothstep(0.,line,y); float q=clamp((y-line)/.115,0.,1.);
    d.x=.0125*wind*a*wave(x,y*.6)+.013*wind*q*sin(x*13.-t*2.2-q*1.8)+.0022*q*sin(x*64.-t*3.4);
    d.y=.0045*wind*a*sin(x*9.-t*1.1); d.z=.40*wind*a*(1.-q*.5)*slope(x,y*.6);
  } else if(motion==4){
    vec2 p=(uv-vec2(.5,-.12))*vec2(aspect,1.); float c=cos(swing),s=sin(swing);
    p=vec2(c*p.x+s*p.y,-s*p.x+c*p.y); vec2 r=p/vec2(aspect,1.)+vec2(.5,-.12); d.xy=uv-r;
    float side=smoothstep(.46,.54,r.x); float q=clamp((r.y-.16)/.78,0.,1.); float skirt=clamp((r.y-.52)/.42,0.,1.);
    d.x+=.030*wind*pow(q,1.5)*sin(t*1.55+side*1.1)+.16*swing*pow(skirt,1.6)+.0035*wind*skirt*sin(r.x*46.+t*2.6+r.y*6.);
    d.z=.22*wind*q*sin(t*1.55+side*1.1)+swing*1.6;
  } else if(motion==5){
    float ph=cell*1.9; float a=(.05+.035*wind)*sin(t*(1.05+.11*cell)+ph)*wind+swing*.8;
    d.x=y*a*.19*(1.+.35*y)+.0012*y*wind*sin(x*150.+t*3.+y*8.); d.z=a*1.8;
  } else if(motion==6){
    d.x=.0085*wind*sin(y*5.-t*1.25)+.003*wind*sin(y*13.-t*2.1); d.y=.004*wind*sin(x*7.-t*1.4); d.z=.25*wind*cos(y*5.-t*1.25);
  } else if(motion==7){
    // the tieback's tassel: a rigid pendulum hanging from the knot of the cord, never bent by the cloth
    vec2 k=vec2(.549,.606); float an=.045*wind*sin(t*1.45+.6)+swing*1.1; float c=cos(an),s=sin(an);
    vec2 p=(uv-k)*vec2(aspect,1.); p=vec2(c*p.x+s*p.y,-s*p.x+c*p.y); d.xy=uv-(p/vec2(aspect,1.)+k); d.z=an*2.;
  }
  return d;
}
vec2 gx,gy;   // screen steps of the still picture: moved pieces must not guess their own mip level
vec4 look_up(vec2 s,float turn){
  vec4 c=mix(textureGrad(before,s,gx,gy),textureGrad(now,s,gx,gy),blend);
  if(shaped<.5||c.a<.004) return c;
  vec3 r=textureGrad(relief,s,gx,gy).rgb; vec3 n=vec3(r.xy*2.-1.,0.); n.z=sqrt(max(.03,1.-dot(n.xy,n.xy)));
  vec3 bent=normalize(n+vec3(-turn,0.,0.));
  // the photograph already holds the window light from the left: only its change with movement is added
  vec3 key=normalize(vec3(-.72,.28,.64)); float body=1.+.95*(max(dot(bent,key),0.)-max(dot(n,key),0.));
  // the lamp in the visitor's hand: distance, form, cast shadow, sheen
  vec3 at=vec3(s.x*aspect,1.-s.y,r.b*.30); vec3 l=vec3(lamp.x*aspect,1.-lamp.y,.52)-at; float far=length(l); l/=far;
  float shade=1.;
  for(int i=1;i<=8;i++){ float f=float(i)/8.*.30; vec3 q=at+l*f*far; float h=textureLod(relief,clamp(vec2(q.x/aspect,1.-q.y),.001,.999),1.).b*.30; shade=min(shade,1.-smoothstep(.010,.07,h-q.z)*.7); }
  float form=max(dot(bent,l),0.); float fall=1./(1.+far*far*6.5);
  vec3 half_=normalize(l+vec3(0.,0.,1.)); float shine=pow(max(dot(bent,half_),0.),26.);
  vec3 lin=pow(c.rgb/c.a,vec3(2.2)); vec3 warm=vec3(1.,.88,.74); float on=lamp.z;
  vec3 lit=lin*body*mix(1.,.80,on)+lin*warm*form*fall*shade*2.3*on+warm*shine*fall*shade*on*(.002+lin*1.1);
  lit/=1.+max(lit.r,max(lit.g,lit.b))*.12*on;
  return vec4(pow(max(lit,0.),vec3(1./2.2))*c.a,c.a);
}
void main(){
  vec2 uv=local*fit.zw+fit.xy; vec4 c=vec4(0.); gx=dFdx(uv); gy=dFdy(uv);
  if(motion==5){
    // five pieces side by side: each keeps its own swing, so neighbours may overlap but are never cut
    float mine=floor(uv.x*5.);
    for(float k=-1.;k<=1.;k++){
      float cell=mine+k; if(cell<0.||cell>4.) continue;
      vec3 d=moved(uv,cell); vec2 s=uv-d.xy; if(floor(s.x*5.)!=cell||s.y>1.) continue;
      vec4 one=look_up(vec2(s.x,max(s.y,.001)),d.z); c=one+c*(1.-one.a);
    }
  } else {
    vec3 d=moved(uv,0.); vec2 s=uv-d.xy;
    if(motion>=1&&shaped>.5) s-=look*(textureLod(relief,clamp(s,.001,.999),1.).b-.5)*(motion==2||motion==7?.3:1.);
    if(motion==1){ vec2 pin=smoothstep(vec2(0.),vec2(.07),uv)*smoothstep(vec2(0.),vec2(.07),1.-uv); s=mix(uv,s,pin.x*pin.y); }
    if(motion>=2&&(s.x<0.||s.x>1.||s.y>1.||(s.y<0.&&motion==6))) discard;
    c=look_up(clamp(s,vec2(.001),vec2(.999)),d.z);
    if(motion==0&&shaped<.5) c.rgb*=1.+.03*sin(t*.31)*sin(t*.17+1.);
  }
  float grain=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;
  color=vec4(clamp(c.rgb+grain/220.*c.a,0.,c.a),c.a);
}`;

type Drawn = { relief: WebGLTexture | null; reliefSrc: string; image: HTMLImageElement; motion: number; loaded: string; now: WebGLTexture | null; before: WebGLTexture | null; mixFrom: number };

export function LivingScene({ layers, className = "", kick = 0, eager = false }: { layers: SceneLayer[]; className?: string; kick?: number; eager?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const gust = useRef<(force: number) => void>(() => {});
  const motionKey = layers.map((layer) => layer.motion).join();

  useEffect(() => { if (kick) gust.current(kick % 2 ? 1 : -1); }, [kick]);

  useEffect(() => {
    const node = root.current;
    const canvas = node?.querySelector("canvas");
    if (!node || !canvas || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "low-power" });
    if (!gl) return;

    const compile = (type: number, source: string) => { const shader = gl.createShader(type)!; gl.shaderSource(shader, source); gl.compileShader(shader); return shader; };
    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(program)); return; }
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, "corner");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    const u = (name: string) => gl.getUniformLocation(program, name);
    const at = { box: u("box"), view: u("view"), now: u("now"), before: u("before"), blend: u("blend"), fit: u("fit"), t: u("t"), wind: u("wind"), swing: u("swing"), aspect: u("aspect"), lamp: u("lamp"), look: u("look"), relief: u("relief"), shaped: u("shaped"), motion: u("motion") };
    gl.uniform1i(at.now, 0);
    gl.uniform1i(at.before, 1);
    gl.uniform1i(at.relief, 2);

    const kinds = motionKey.split(",");
    const drawn: Drawn[] = [...node.querySelectorAll<HTMLImageElement>("img[data-layer]")].map((image, index) => ({ image, relief: null, reliefSrc: "", motion: motions.indexOf(kinds[index] as SceneMotion), loaded: "", now: null, before: null, mixFrom: 0 }));

    let alive = true;
    const upload = (image: HTMLImageElement) => {
      const texture = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return texture;
    };

    let quality = 1;
    let width = 0, height = 0, boxes: number[][] = [], fits: number[][] = [];
    const measure = () => {
      const area = node.getBoundingClientRect();
      const scale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3_200_000 / Math.max(1, area.width * area.height))) * quality;
      width = area.width; height = area.height;
      const w = Math.round(width * scale), h = Math.round(height * scale);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
      boxes = []; fits = [];
      drawn.forEach(({ image, motion }) => {
        const r = image.getBoundingClientRect(), style = getComputedStyle(image);
        const iw = image.naturalWidth || 1, ih = image.naturalHeight || 1;
        const cover = style.objectFit === "cover", s = cover ? Math.max(r.width / iw, r.height / ih) : r.width / iw;
        const [px, py] = style.objectPosition.split(" ").map((value) => parseFloat(value) / 100);
        const fw = cover ? r.width / (iw * s) : 1, fh = cover ? r.height / (ih * s) : 1;
        const fx = (1 - fw) * (Number.isFinite(px) ? px : .5), fy = (1 - fh) * (Number.isFinite(py) ? py : .5);
        const pad = motion >= 4 && motion <= 6 ? .16 : 0;   // room to swing beyond the picture's own edges
        boxes.push([r.left - area.left - r.width * pad, r.top - area.top - r.height * .02 * (pad ? 1 : 0), r.width * (1 + 2 * pad), r.height * (pad ? 1.06 : 1)]);
        fits.push([fx - fw * pad, fy - (pad ? .02 * fh : 0), fw * (1 + 2 * pad), fh * (pad ? 1.06 : 1)]);
      });
    };

    let frame = 0, last = 0, time = 0, visible = false, shown = false;
    let extra = 0, swing = 0, speed = 0, tx = .5, ty = .5, lx = .3, ly = .35, held = 0;
    /* Under 24 frames a second the picture gets lighter step by step; still under 12, the cloth stays a photograph. 30 fps (phones saving battery) is fine as it is. */
    let counted = 0, spent = 0, settle = 12;
    const pace = (gap: number) => {
      if (settle > 0) { settle -= 1; return; }
      if (gap > 700) return;
      counted += 1; spent += gap;
      if (counted < 20) return;
      const average = spent / counted;
      counted = 0; spent = 0;
      if (average < 42) return;
      settle = 6;
      if (quality > .4) { quality *= average > 80 ? .5 : .72; measure(); return; }
      if (average > 84) { visible = false; seen.disconnect(); node.classList.remove("is-live"); }
    };
    const draw = (stamp: number) => {
      pace(stamp - last);
      frame = visible ? requestAnimationFrame(draw) : 0;
      if (!visible) return;
      const dt = Math.min((stamp - last) / 1000, .04);
      last = stamp;
      extra *= Math.exp(-dt * .9);
      // the lamp follows the pointer; left alone it wanders over the folds by itself
      const own = stamp > held, follow = 1 - Math.pow(own ? .985 : .92, dt * 60);
      lx += ((own ? .5 + .38 * Math.sin(time * .34 - .6) : tx) - lx) * follow; ly += ((own ? .42 + .2 * Math.sin(time * .23) : ty) - ly) * follow;
      const rise = Math.min(1, time / 1.2);
      const wind = .82 + .34 * Math.sin(time * .43) * Math.sin(time * .19 + 1.2) + Math.abs(extra) * .9;
      time += dt * (1 + Math.min(1, Math.abs(extra)) * .5);
      speed += (-7.5 * swing - .85 * speed + .16 * Math.sin(time * 1.9) * wind) * dt;
      swing += speed * dt;
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(at.view, width, height);
      gl.uniform1f(at.t, time); gl.uniform1f(at.wind, wind); gl.uniform1f(at.swing, swing);
      let ready = true;
      drawn.forEach((layer, index) => {
        const source = layer.image.currentSrc;
        if (layer.image.complete && layer.image.naturalWidth && source !== layer.loaded) {
          if (layer.before && layer.before !== layer.now) gl.deleteTexture(layer.before);
          layer.before = layer.now; layer.now = upload(layer.image); layer.before ||= layer.now;
          layer.loaded = source; layer.mixFrom = stamp;
          measure();
        }
        if (!layer.now) { ready = false; return; }
        const wanted = layer.image.dataset.relief || "";
        if (wanted && wanted !== layer.reliefSrc) {
          layer.reliefSrc = wanted;
          const map = new Image();
          map.onload = () => { if (!alive || layer.reliefSrc !== wanted) return; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); const old = layer.relief; layer.relief = upload(map); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.deleteTexture(old); };
          map.src = wanted;
        }
        const [bx, by, bw, bh] = boxes[index], fit = fits[index];
        const progress = Math.min(1, (stamp - layer.mixFrom) / 900);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, layer.now);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, layer.before);
        gl.uniform1f(at.blend, progress * progress * (3 - 2 * progress));
        gl.uniform4f(at.box, bx, by, bw, bh);
        gl.uniform4f(at.fit, fit[0], fit[1], fit[2], fit[3]);
        gl.uniform1f(at.aspect, layer.image.naturalWidth / layer.image.naturalHeight);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, layer.relief);
        gl.uniform1f(at.shaped, layer.relief ? 1 : 0);
        gl.uniform3f(at.lamp, (lx * width - bx) / bw * fit[2] + fit[0], (ly * height - by) / bh * fit[3] + fit[1], rise);
        gl.uniform2f(at.look, (lx - .5) * .012, (ly - .5) * .006);
        gl.uniform1i(at.motion, layer.motion);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      });
      if (ready && !shown) { shown = true; node.classList.add("is-live"); }
    };

    gust.current = (force) => { extra = Math.min(1, extra + .7); speed += force * .13; };
    let px = 0, stampBefore = 0;
    const move = (clientX: number, clientY: number, stamp: number) => {
      const area = node.getBoundingClientRect();
      if (clientY < area.top || clientY > area.bottom || clientX < area.left || clientX > area.right) return;
      const gap = stamp - stampBefore, velocity = gap > 0 && gap < 90 ? Math.max(-2, Math.min(2, (clientX - px) / gap)) : 0;
      tx = (clientX - area.left) / area.width; ty = (clientY - area.top) / area.height; px = clientX; stampBefore = stamp;
held = stamp + 2600; extra = Math.min(.55, extra + Math.abs(velocity) * .02); speed = Math.max(-.22, Math.min(.22, speed + velocity * .006));
    };
    const onPointer = (event: PointerEvent) => { if (event.pointerType !== "touch") move(event.clientX, event.clientY, event.timeStamp); };
    const onTouch = (event: TouchEvent) => { const touch = event.touches[0]; if (touch) move(touch.clientX, touch.clientY, event.timeStamp); };
    let scrolled = window.scrollY;
    const onScroll = () => {
      const delta = window.scrollY - scrolled; scrolled = window.scrollY;
      if (!visible) return;
      extra = Math.min(.8, extra + Math.min(.08, Math.abs(delta) * .0016)); speed = Math.max(-.22, Math.min(.22, speed + Math.max(-.012, Math.min(.012, delta * .0002))));
    };
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !frame) { last = performance.now(); measure(); frame = requestAnimationFrame(draw); }
    }, { rootMargin: "80px" });
    const sized = new ResizeObserver(measure);
    const lost = (event: Event) => { event.preventDefault(); visible = false; seen.disconnect(); node.classList.remove("is-live"); };
    measure();
    seen.observe(node);
    sized.observe(node);
    canvas.addEventListener("webglcontextlost", lost);
    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("touchmove", onTouch, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      visible = false; alive = false;
      seen.disconnect(); sized.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("touchmove", onTouch);
      window.removeEventListener("scroll", onScroll);
      node.classList.remove("is-live");
      drawn.forEach((layer) => { gl.deleteTexture(layer.now); gl.deleteTexture(layer.relief); if (layer.before !== layer.now) gl.deleteTexture(layer.before); });
      gl.deleteProgram(program); gl.deleteBuffer(buffer);
      gust.current = () => {};
    };
  }, [motionKey]);

  return <div className={`living ${className}`} ref={root}>
    {layers.map((layer, index) => <img key={index} data-layer data-relief={layer.relief} className={layer.className} src={layer.src} srcSet={layer.srcSet} sizes={layer.sizes} alt={layer.alt || ""} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : "auto"} />)}
    <canvas aria-hidden="true" />
  </div>;
}
