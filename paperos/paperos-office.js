(function(root, factory){
  if(typeof module === "object" && module.exports) module.exports = factory();
  else root.PaperOSOffice = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function(){
  "use strict";
  var te = new TextEncoder();
  function esc(v){ return String(v == null ? "" : v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;"); }
  function hex(v, fallback){ var x=String(v||"").replace(/^#/,"").toUpperCase(); return /^[0-9A-F]{6}$/.test(x)?x:fallback; }
  function crc32(bytes){ var c, crc=0xFFFFFFFF; for(var i=0;i<bytes.length;i++){ c=(crc^bytes[i])&255; for(var k=0;k<8;k++) c=(c&1)?(0xEDB88320^(c>>>1)):(c>>>1); crc=(crc>>>8)^c; } return (crc^0xFFFFFFFF)>>>0; }
  function u16(n){ return [n&255,(n>>>8)&255]; }
  function u32(n){ return [n&255,(n>>>8)&255,(n>>>16)&255,(n>>>24)&255]; }
  function zipEntries(entries){
    var chunks=[], central=[], offset=0;
    entries.forEach(function(e){
      var name=te.encode(e.name), data=e.data instanceof Uint8Array?e.data:te.encode(String(e.data)), crc=crc32(data);
      var local=new Uint8Array([].concat([80,75,3,4],u16(20),u16(0),u16(0),u16(0),u16(0),u32(crc),u32(data.length),u32(data.length),u16(name.length),u16(0)));
      chunks.push(local,name,data);
      var cent=new Uint8Array([].concat([80,75,1,2],u16(20),u16(20),u16(0),u16(0),u16(0),u16(0),u32(crc),u32(data.length),u32(data.length),u16(name.length),u16(0),u16(0),u16(0),u16(0),u32(0),u32(offset)));
      central.push(cent,name); offset += local.length + name.length + data.length;
    });
    var cdSize=central.reduce(function(s,x){return s+x.length;},0);
    var end=new Uint8Array([].concat([80,75,5,6],u16(0),u16(0),u16(entries.length),u16(entries.length),u32(cdSize),u32(offset),u16(0)));
    var all=chunks.concat(central,[end]), total=all.reduce(function(s,x){return s+x.length;},0), out=new Uint8Array(total), p=0;
    all.forEach(function(x){ out.set(x,p); p+=x.length; });
    return out.buffer;
  }
  function part(name, xml){ return {name:name, data:te.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+xml)}; }
  function rels(items){ return '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+items.map(function(x){return '<Relationship Id="'+x[0]+'" Type="'+x[1]+'" Target="'+esc(x[2])+'"/>';}).join("")+'</Relationships>'; }
  var REL={office:"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument",core:"http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties",app:"http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties",styles:"http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles",theme:"http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme",slide:"http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide",master:"http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster",layout:"http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout"};

  function parseLayoutRules(text){
    var s=String(text||""), out={}; var cn=/(宋体|黑体|仿宋|楷体|微软雅黑|等线)/.exec(s); if(cn) out.fontName=cn[1];
    var en=/(Times New Roman|Arial|Calibri)/i.exec(s); if(en) out.latinFont=en[1];
    var sizes={"初号":42,"小初":36,"一号":26,"小一":24,"二号":22,"小二":18,"三号":16,"小三":15,"四号":14,"小四":12,"五号":10.5,"小五":9};
    var body=/正文[^\n。；]{0,24}?(初号|小初|一号|小一|二号|小二|三号|小三|四号|小四|五号|小五)/.exec(s) || /(小四|五号|四号)(?:字)?/.exec(s);
    if(body && sizes[body[1]]) out.fontSizePt=sizes[body[1]];
    var heading=/一级标题[^\n。；]{0,24}?(初号|小初|一号|小一|二号|小二|三号|小三|四号|小四|五号|小五)/.exec(s);
    if(heading && sizes[heading[1]]) out.headingSizePt=sizes[heading[1]];
    var pts=/(?:字号|正文)[^\n。；]{0,12}?(\d+(?:\.\d+)?)\s*(?:pt|磅)/i.exec(s); if(pts) out.fontSizePt=Number(pts[1]);
    var lh=/行距\s*(\d+(?:\.\d+)?)\s*倍/.exec(s); if(lh) out.lineHeight=Number(lh[1]);
    var both=/页边距[^\n。；]{0,20}?上下\s*(\d+(?:\.\d+)?)\s*(?:cm|厘米)[^\n。；]{0,12}?左右\s*(\d+(?:\.\d+)?)\s*(?:cm|厘米)/i.exec(s);
    if(both){ out.marginTopCm=Number(both[1]); out.marginBottomCm=Number(both[1]); out.marginLeftCm=Number(both[2]); out.marginRightCm=Number(both[2]); }
    [["上","marginTopCm"],["下","marginBottomCm"],["左","marginLeftCm"],["右","marginRightCm"]].forEach(function(x){ var m=new RegExp(x[0]+"边距\\s*(\\d+(?:\\.[0-9]+)?)\\s*(?:cm|厘米)","i").exec(s); if(m) out[x[1]]=Number(m[1]); });
    return out;
  }

  function headingLevel(s){
    var x=String(s||"").trim();
    if(/^第[一二三四五六七八九十百0-9]+章|^\d+(\.\d+)?\s/.test(x)) return 1;
    if(/^[一二三四五六七八九十]+、|^\d+(\.\d+)?[、.]/.test(x)) return 2;
    if(/^（[一二三四五六七八九十]+）|^\([一二三四五六七八九十]+\)/.test(x)) return 3;
    if(/^(摘要|Abstract|目录|参考文献|附录|致谢)\b/i.test(x)) return 1;
    return 0;
  }
  function buildStyledDocx(o){
    o=o||{}; var l=Object.assign({fontName:"宋体",latinFont:"Times New Roman",fontSizePt:12,headingSizePt:16,lineHeight:1.5,marginTopCm:2.54,marginBottomCm:2.54,marginLeftCm:3.18,marginRightCm:3.18},o.layout||{});
    var title=o.title||"未命名文档", paragraphs=Array.isArray(o.paragraphs)?o.paragraphs:[];
    function ppr(level){ var out="<w:pPr>"+(level?'<w:pStyle w:val="Heading'+level+'"/>':"")+'<w:spacing w:line="'+Math.round(Number(l.lineHeight)*240)+'" w:lineRule="auto" w:before="0" w:after="120"/>'; if(/^[图表]\d*/.test(level?"":"")) out+='<w:jc w:val="center"/>'; return out+"</w:pPr>"; }
    function run(text,level){ var pt=level?(level===1?l.headingSizePt:Math.max(Number(l.fontSizePt),Number(l.headingSizePt)-1)):l.fontSizePt; return '<w:r><w:rPr><w:rFonts w:ascii="'+esc(l.latinFont)+'" w:hAnsi="'+esc(l.latinFont)+'" w:eastAsia="'+esc(l.fontName)+'"/><w:sz w:val="'+Math.round(pt*2)+'"/><w:szCs w:val="'+Math.round(pt*2)+'"/>'+(level?'<w:b/>':'')+'</w:rPr><w:t xml:space="preserve">'+esc(text)+'</w:t></w:r>'; }
    var ps='<w:p>'+ppr(0)+run(title,1)+'</w:p>';
    paragraphs.forEach(function(x){ var s=String(x||""), lv=headingLevel(s), center=/^[图表]\s*\d/.test(s.trim()); if(!s.trim()) return; ps+='<w:p><w:pPr>'+(lv?'<w:pStyle w:val="Heading'+lv+'"/>':'')+'<w:spacing w:line="'+Math.round(Number(l.lineHeight)*240)+'" w:lineRule="auto" w:after="120"/>'+(center?'<w:jc w:val="center"/>':'')+'</w:pPr>'+run(s,lv)+'</w:p>'; });
    var styles='<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="'+esc(l.latinFont)+'" w:hAnsi="'+esc(l.latinFont)+'" w:eastAsia="'+esc(l.fontName)+'"/><w:sz w:val="'+Math.round(Number(l.fontSizePt)*2)+'"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>';
    [1,2,3].forEach(function(n){ var size=n===1?l.headingSizePt:Math.max(l.fontSizePt,l.headingSizePt-n+1); styles+='<w:style w:type="paragraph" w:styleId="Heading'+n+'"><w:name w:val="heading '+n+'"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:rPr><w:b/><w:sz w:val="'+Math.round(Number(size)*2)+'"/></w:rPr></w:style>'; });
    styles+='</w:styles>';
    var body='<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+ps+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="'+Math.round(Number(l.marginTopCm)*567)+'" w:right="'+Math.round(Number(l.marginRightCm)*567)+'" w:bottom="'+Math.round(Number(l.marginBottomCm)*567)+'" w:left="'+Math.round(Number(l.marginLeftCm)*567)+'" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>';
    var ct='<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>';
    return zipEntries([part("[Content_Types].xml",ct),part("_rels/.rels",rels([["rId1",REL.office,"word/document.xml"]])),part("word/document.xml",body),part("word/styles.xml",styles),part("word/_rels/document.xml.rels",rels([["rId1",REL.styles,"styles.xml"]]))]);
  }

  function color(name){ return '<a:'+name+'><a:srgbClr val="#"/></a:'+name+'>'; }
  function clr(name,val){ return '<a:'+name+'><a:srgbClr val="'+val+'"/></a:'+name+'>'; }
  function pptThemeXml(t){
    var fills=['<a:solidFill><a:srgbClr val="'+t.accent+'"/></a:solidFill>','<a:solidFill><a:srgbClr val="'+t.secondary+'"/></a:solidFill>','<a:solidFill><a:srgbClr val="'+t.highlight+'"/></a:solidFill>'].join("");
    var lines='<a:ln w="9525"><a:solidFill><a:srgbClr val="'+t.accent+'"/></a:solidFill></a:ln><a:ln w="25400"><a:solidFill><a:srgbClr val="'+t.secondary+'"/></a:solidFill></a:ln><a:ln w="38100"><a:solidFill><a:srgbClr val="'+t.ink+'"/></a:solidFill></a:ln>';
    var effects='<a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle>';
    var bg='<a:solidFill><a:srgbClr val="'+t.background+'"/></a:solidFill><a:solidFill><a:srgbClr val="'+t.secondary+'"/></a:solidFill><a:solidFill><a:srgbClr val="'+t.accent+'"/></a:solidFill>';
    return '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="'+esc(t.name||"PaperOS")+'"><a:themeElements><a:clrScheme name="'+esc(t.name||"PaperOS")+'">'+clr("dk1",t.ink)+clr("lt1",t.background)+clr("dk2",t.ink)+clr("lt2",t.secondary)+clr("accent1",t.accent)+clr("accent2",t.secondary)+clr("accent3",t.highlight)+clr("accent4",t.accent)+clr("accent5",t.secondary)+clr("accent6",t.highlight)+clr("hlink",t.accent)+clr("folHlink",t.secondary)+'</a:clrScheme><a:fontScheme name="PaperOS"><a:majorFont><a:latin typeface="Arial"/><a:ea typeface="微软雅黑"/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Arial"/><a:ea typeface="微软雅黑"/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="PaperOS"><a:fillStyleLst>'+fills+'</a:fillStyleLst><a:lnStyleLst>'+lines+'</a:lnStyleLst><a:effectStyleLst>'+effects+'</a:effectStyleLst><a:bgFillStyleLst>'+bg+'</a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>';
  }
  function textBox(id,name,x,y,w,h,paras){
    return '<p:sp><p:nvSpPr><p:cNvPr id="'+id+'" name="'+esc(name)+'"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="'+x+'" y="'+y+'"/><a:ext cx="'+w+'" cy="'+h+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" rIns="0" tIns="0" bIns="0"/><a:lstStyle/>'+paras+'</p:txBody></p:sp>';
  }
  function buildPptx(o){
    o=o||{}; var title=o.title||"答辩汇报", slides=Array.isArray(o.slides)&&o.slides.length?o.slides:[{title:title,bullets:[]}];
    var th=Object.assign({id:"siyuan",name:"思源深蓝",accent:"#163E73",secondary:"#2B6CB0",highlight:"#0E7490",background:"#FFFFFF",ink:"#152438"},o.theme||{});
    th.accent=hex(th.accent,"163E73"); th.secondary=hex(th.secondary,"2B6CB0"); th.highlight=hex(th.highlight,"0E7490"); th.background=hex(th.background,"FFFFFF"); th.ink=hex(th.ink||th.text,"152438");
    var files=[], slideCount=slides.length, overrides=[];
    function add(name,xml){ files.push(part(name,xml)); }
    overrides.push('<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>');
    overrides.push('<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>');
    overrides.push('<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>');
    overrides.push('<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>');
    overrides.push('<Override PartName="/ppt/presProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presProps+xml"/>');
    overrides.push('<Override PartName="/ppt/viewProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.viewProps+xml"/>');
    overrides.push('<Override PartName="/ppt/tableStyles.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.tableStyles+xml"/>');
    slides.forEach(function(_,i){ overrides.push('<Override PartName="/ppt/slides/slide'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>'); });
    overrides.push('<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>');
    overrides.push('<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>');
    add("[Content_Types].xml",'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+overrides.join("")+'</Types>');
    add("_rels/.rels",rels([["rId1",REL.office,"ppt/presentation.xml"],["rId2",REL.core,"docProps/core.xml"],["rId3",REL.app,"docProps/app.xml"]]));
    var now=new Date().toISOString();
    var bp=o.blueprint||{}, bpText=bp&&bp.sections?JSON.stringify(bp):"";
    add("docProps/core.xml",'<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>'+esc(title)+'</dc:title><dc:subject>'+esc("论文答辩PPT · "+(th.name||th.id||"PaperOS"))+'</dc:subject><dc:creator>PaperOS</dc:creator><cp:keywords>'+esc("PaperOS,theme="+(th.id||"")+","+(th.name||"")+",pages="+slideCount+(bp.durationMin?",duration="+bp.durationMin:""))+'</cp:keywords><dc:description>'+esc(bpText)+'</dc:description><dcterms:created xsi:type="dcterms:W3CDTF">'+now+'</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">'+now+'</dcterms:modified></cp:coreProperties>');
    add("docProps/app.xml",'<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>PaperOS</Application><PresentationFormat>Widescreen</PresentationFormat><Slides>'+slideCount+'</Slides><Company>PaperOS</Company><AppVersion>3.2</AppVersion></Properties>');
    var presRels=[["rId1",REL.master,"slideMasters/slideMaster1.xml"]]; slides.forEach(function(_,i){presRels.push(["rId"+(i+2),REL.slide,"slides/slide"+(i+1)+".xml"]);}); presRels.push(["rId"+(slides.length+2),"http://schemas.openxmlformats.org/officeDocument/2006/relationships/presProps","presProps.xml"],["rId"+(slides.length+3),"http://schemas.openxmlformats.org/officeDocument/2006/relationships/viewProps","viewProps.xml"],["rId"+(slides.length+4),"http://schemas.openxmlformats.org/officeDocument/2006/relationships/tableStyles","tableStyles.xml"]);
    add("ppt/presentation.xml",'<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>'+slides.map(function(_,i){return '<p:sldId id="'+(256+i)+'" r:id="rId'+(i+2)+'"/>';}).join("")+'</p:sldIdLst><p:sldSz cx="12192000" cy="6858000" type="screen16x9"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>');
    add("ppt/_rels/presentation.xml.rels",rels(presRels));
    add("ppt/presProps.xml",'<p:presentationPr xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"/>');
    add("ppt/viewProps.xml",'<p:viewPr xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:normalViewPr><p:restoredLeft sz="15620"/><p:restoredTop sz="94660"/></p:normalViewPr><p:gridSpacing cx="72008" cy="72008"/></p:viewPr>');
    add("ppt/tableStyles.xml",'<a:tblStyleLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>');
    var emptyTree='<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree>';
    add("ppt/slideMasters/slideMaster1.xml",'<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="'+th.background+'"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>'+emptyTree+'</p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle><a:lvl1pPr algn="l"><a:defRPr sz="3000" b="1"><a:solidFill><a:srgbClr val="'+th.ink+'"/></a:solidFill><a:latin typeface="Arial"/><a:ea typeface="微软雅黑"/></a:defRPr></a:lvl1pPr></p:titleStyle><p:bodyStyle><a:lvl1pPr marL="342900" indent="-342900"><a:defRPr sz="2200"><a:solidFill><a:srgbClr val="'+th.ink+'"/></a:solidFill><a:latin typeface="Arial"/><a:ea typeface="微软雅黑"/></a:defRPr></a:lvl1pPr></p:bodyStyle><p:otherStyle><a:lvl1pPr><a:defRPr sz="1800"><a:solidFill><a:srgbClr val="'+th.ink+'"/></a:solidFill></a:defRPr></a:lvl1pPr></p:otherStyle></p:txStyles></p:sldMaster>');
    add("ppt/slideMasters/_rels/slideMaster1.xml.rels",rels([["rId1",REL.layout,"../slideLayouts/slideLayout1.xml"],["rId2",REL.theme,"../theme/theme1.xml"]]));
    add("ppt/slideLayouts/slideLayout1.xml",'<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1"><p:cSld name="Blank">'+emptyTree+'</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>');
    add("ppt/slideLayouts/_rels/slideLayout1.xml.rels",rels([["rId1",REL.master,"../slideMasters/slideMaster1.xml"]]));
    add("ppt/theme/theme1.xml",pptThemeXml(th));
    slides.forEach(function(s,i){
      var isTitle=i===0, accentBar='<p:sp><p:nvSpPr><p:cNvPr id="2" name="Accent Bar"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="228600" cy="6858000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="'+th.accent+'"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>';
      var titleParas='<a:p><a:pPr algn="'+(isTitle?'ctr':'l')+'"/><a:r><a:rPr sz="'+(isTitle?'3800':'3000')+'" b="1" dirty="0"><a:solidFill><a:srgbClr val="'+th.ink+'"/></a:solidFill><a:latin typeface="Arial"/><a:ea typeface="微软雅黑"/></a:rPr><a:t>'+esc(s.title||(isTitle?title:""))+'</a:t></a:r></a:p>';
      var titleBox=textBox(3,"Title",isTitle?1143000:685800,isTitle?2011680:400050,isTitle?9906000:10820400,isTitle?1280160:731520,titleParas);
      var body='';
      if(isTitle){ var sub=(s.bullets&&s.bullets.length?s.bullets.join("　"):(o.subtitle||"")); if(sub) body=textBox(4,"Subtitle",1371600,3474720,9448800,640080,'<a:p><a:pPr algn="ctr"/><a:r><a:rPr sz="1800" dirty="0"><a:solidFill><a:srgbClr val="'+th.secondary+'"/></a:solidFill><a:latin typeface="Arial"/><a:ea typeface="微软雅黑"/></a:rPr><a:t>'+esc(sub)+'</a:t></a:r></a:p>'); }
      else if(s.bullets&&s.bullets.length){
        var paras=s.bullets.map(function(b){return '<a:p><a:pPr marL="428625" indent="-285750"><a:spcBef><a:spcPts val="900"/></a:spcBef><a:buFont typeface="Arial"/><a:buChar char="•"/></a:pPr><a:r><a:rPr sz="2200" dirty="0"><a:solidFill><a:srgbClr val="'+th.ink+'"/></a:solidFill><a:latin typeface="Arial"/><a:ea typeface="微软雅黑"/></a:rPr><a:t>'+esc(b)+'</a:t></a:r></a:p>';}).join(""); body=textBox(4,"Content",800100,1280160,10515600,4846320,paras);
      }
      var footer=textBox(5,"Footer",685800,6400800,10820400,256032,'<a:p><a:pPr algn="r"/><a:r><a:rPr sz="1000" dirty="0"><a:solidFill><a:srgbClr val="'+th.secondary+'"/></a:solidFill><a:latin typeface="Arial"/><a:ea typeface="微软雅黑"/></a:rPr><a:t>'+esc((th.name||"PaperOS")+" · "+(i+1)+" / "+slideCount)+'</a:t></a:r></a:p>');
      add("ppt/slides/slide"+(i+1)+".xml",'<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="'+th.background+'"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>'+accentBar+titleBox+body+footer+'</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>');
      add("ppt/slides/_rels/slide"+(i+1)+".xml.rels",rels([["rId1",REL.layout,"../slideLayouts/slideLayout1.xml"]]));
    });
    return zipEntries(files);
  }
  return {buildPptx:buildPptx, buildStyledDocx:buildStyledDocx, parseLayoutRules:parseLayoutRules};
});
