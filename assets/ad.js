const slots = {
  "bda91ec82cdf723b1987f4a3bcb2ded9": [
    728,
    90
  ],
  "d7ac45290e5d24f5265d3f74aa5321c4": [
    468,
    60
  ],
  "5ac4038d5c0323ce5256f7b6e97a1ce0": [
    320,
    50
  ],
  "b21d666f38b3e8951ace4b11749a5d57": [
    300,
    250
  ],
  "963866e0da57bcbcf11524ec92cf2f54": [
    160,
    300
  ],
  "630c43e4aa4957a3e48fd237858f712a": [
    160,
    600
  ]
};
const key=location.hash.slice(1);
if(Object.hasOwn(slots,key)){
  const [width,height]=slots[key];
  window.atOptions={key,width,height,format:'iframe',params:{}};
  const script=document.createElement('script');
  script.src='https://bauval.org/22/'+key;
  document.body.append(script);
}
