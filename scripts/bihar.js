async () => {
let places=[]
for(let name of ['Munger','Bhagalpur']){
let g=await produck.call({route_id:"open-meteo-geocoding:get:/v1/search",query:{name,count:3,countryCode:"IN"}})
let {latitude,longitude,admin1,timezone,country}=g.body.results[0]
places.push({name,latitude,longitude,admin1,timezone,country,ms:g.latency_ms})
}
let r=await produck.call({route_id:"graphhopper:get:/route",query:{point:places.map(g=>g.latitude+","+g.longitude),profile:"car",points_encoded:false,instructions:true}});let p=r.body?.paths?.[0];
let points=p.points.coordinates
let d=[0],t=[0]
for(let i=1;i<points.length;i++){
let [x,y]=points[i-1], [a,b]=points[i]
d.push(d[i-1]+Math.hypot((a-x)*Math.cos((y+b)*Math.PI/360),y-b))
}
for(let s of p.instructions){
let [a,b]=s.interval
for(let i=a+1;i<=b;i++)t[i]=t[a]+s.time*(d[i]-d[a])/(d[b]-d[a])
}
let samples=[]
for(let k=0;k<9;k++){
let target=d[d.length-1]*k/8,i=1
while(i<d.length-1&&d[i]<target)i++
let f=(target-d[i-1])/(d[i]-d[i-1])
samples.push({point:points[i].map((v,j)=>points[i-1][j]+f*(v-points[i-1][j])),elapsed:t[i-1]+f*(t[i]-t[i-1])})
}
let w=await produck.call({route_id:"open-meteo:get:/v1/forecast",query:{latitude:samples.map(s=>s.point[1].toFixed(5)).join(","),longitude:samples.map(s=>s.point[0].toFixed(5)).join(","),hourly:["precipitation_probability","precipitation","wind_speed_10m","wind_gusts_10m","weather_code","temperature_2m"],timezone:"GMT",forecast_days:3}});
if(w.body_truncated||w.status!==200)return {status:w.status,truncated:w.body_truncated}
for(let i=0;i<9;i++){
let h=w.body[i].hourly
samples[i].hours=h.time.map((time,j)=>[time,...Object.keys(h).filter(k=>k!=="time").map(k=>h[k][j])])
}
return {places,points,distance:p.distance,time:p.time,samples,fields:Object.keys(w.body[0].hourly),units:w.body[0].hourly_units,routeMs:r.latency_ms,weatherMs:w.latency_ms,retrieved:new Date().toISOString()}
}
