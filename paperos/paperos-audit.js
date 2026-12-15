(function(root, factory){
  if(typeof module === "object" && module.exports) module.exports = factory();
  else root.PaperOSAudit = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function(){
  "use strict";
  var te = new TextEncoder(), td = new TextDecoder();
  function esc(s){ return String(s == null ? "" : s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;"); }
  function crc32(bytes){
    var c, crc = 0xFFFFFFFF;
    for(var i=0;i<bytes.length;i++){ c = (crc ^ bytes[i]) & 0xFF; for(var k=0;k<8;k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); crc = (crc >>> 8) ^ c; }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  function u16(n){ return [n & 255, (n >>> 8) & 255]; }
  function u32(n){ return [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]; }
  function zipEntries(entries){
    var chunks=[], central=[], offset=0;
    entries.forEach(function(e){
      var name=te.encode(e.name), data=e.data instanceof Uint8Array ? e.data : te.encode(String(e.data));
      var crc=crc32(data), local=[].concat([80,75,3,4],u16(20),u16(0),u16(0),u16(0),u16(0),u32(crc),u32(data.length),u32(data.length),u16(name.length),u16(0));
      chunks.push(new Uint8Array(local), name, data);
      var cent=[].concat([80,75,1,2],u16(20),u16(20),u16(0),u16(0),u16(0),u16(0),u32(crc),u32(data.length),u32(data.length),u16(name.length),u16(0),u16(0),u16(0),u16(0),u32(0),u32(offset));
      central.push(new Uint8Array(cent), name);
      offset += local.length + name.length + data.length;
    });
    var cdOffset=offset, cdChunks=central; var cdSize=cdChunks.reduce(function(s,x){return s+x.length;},0);
    var eocd=new Uint8Array([].concat([80,75,5,6],u16(0),u16(0),u16(entries.length),u16(entries.length),u32(cdSize),u32(cdOffset),u16(0)));
    var all=chunks.concat(cdChunks,[eocd]), total=all.reduce(function(s,x){return s+x.length;},0), out=new Uint8Array(total), p=0;
    all.forEach(function(x){ out.set(x,p); p+=x.length; });
    return out.buffer;
  }
  function part(name, xml){ return {name:name, data:te.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + xml)}; }
  function para(text, style){ return '<w:p>'+(style?'<w:pPr><w:pStyle w:val="'+style+'"/></w:pPr>':'')+'<w:r><w:t xml:space="preserve">'+esc(text)+'</w:t></w:r></w:p>'; }
  function table(rows){
    var xml='<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders><w:top w:val="single" w:sz="8" w:color="000000"/><w:bottom w:val="single" w:sz="8" w:color="000000"/><w:insideH w:val="single" w:sz="4" w:color="BFBFBF"/><w:left w:val="nil"/><w:right w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders></w:tblPr>';
    rows.forEach(function(r){ xml+='<w:tr>'; r.forEach(function(c){ xml+='<w:tc><w:p><w:r><w:t xml:space="preserve">'+esc(c)+'</w:t></w:r></w:p></w:tc>'; }); xml+='</w:tr>'; });
    return xml+'</w:tbl>';
  }
  function commentsDocx(opts){
    opts=opts||{};
    var title=opts.title||"PaperOS 批注审阅";
    var paragraphs=(opts.paragraphs||[]).map(function(x){return String(x||"");});
    var comments=(opts.comments||[]).slice();
    var byPara={};
    comments.forEach(function(c,idx){ var pi=Number(c.paragraphIndex); if(!Number.isInteger(pi)||pi<0||pi>=paragraphs.length) pi=0; c.__id=c.id!=null?c.id:idx; (byPara[pi]=byPara[pi]||[]).push(c); });
    var body='';
    paragraphs.forEach(function(p,i){
      var cs=byPara[i]||[];
      var inner='';
      if(!cs.length) inner='<w:r><w:t xml:space="preserve">'+esc(p)+'</w:t></w:r>';
      else {
        cs.forEach(function(c){ inner+='<w:commentRangeStart w:id="'+c.__id+'"/>'; });
        inner+='<w:r><w:t xml:space="preserve">'+esc(p)+'</w:t></w:r>';
        cs.forEach(function(c){ inner+='<w:commentRangeEnd w:id="'+c.__id+'"/><w:r><w:rPr><w:rStyle w:val="CommentReference"/></w:rPr><w:commentReference w:id="'+c.__id+'"/></w:r>'; });
      }
      body+='<w:p>'+inner+'</w:p>';
    });
    var doc='<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+para(title,"Title")+body+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1800" w:bottom="1440" w:left="1800"/></w:sectPr></w:body></w:document>';
    var commentsXml='<w:comments xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'+comments.map(function(c){ var id=c.__id!=null?c.__id:0; return '<w:comment w:id="'+id+'" w:author="'+esc(c.author||"PaperOS")+'" w:initials="PO" w:date="'+new Date().toISOString()+'"><w:p><w:r><w:t xml:space="preserve">'+esc(c.text||"")+'</w:t></w:r></w:p></w:comment>'; }).join("")+'</w:comments>';
    var styles='<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:rFonts w:eastAsia="宋体" w:ascii="Times New Roman"/><w:sz w:val="24"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style><w:style w:type="character" w:styleId="CommentReference"><w:name w:val="annotation reference"/><w:rPr><w:sz w:val="16"/></w:rPr></w:style></w:styles>';
    var ct='<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/></Types>';
    var rels='<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
    var docRels='<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdComments" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="comments.xml"/></Relationships>';
    return zipEntries([part("[Content_Types].xml",ct),part("_rels/.rels",rels),part("word/document.xml",doc),part("word/styles.xml",styles),part("word/comments.xml",commentsXml),part("word/_rels/document.xml.rels",docRels)]);
  }
  function responseDocx(opts){
    opts=opts||{};
    var items=opts.items||[], gates=(opts.gates&&opts.gates.checks)||[];
    var body=para(opts.title||"导师批注修改说明表","Title")+para("修订模式："+(opts.mode||"PaperOS 精修/审阅")+"　日期："+(opts.date||new Date().toLocaleString()));
    var summary=opts.summary||{totalDirectives:items.length,applied:items.filter(function(i){return i.status!=="pending";}).length};
    body+=para("【修订总览】共处理 "+(summary.totalDirectives||items.length)+" 条；已应用 "+(summary.applied||0)+" 条；待处理 "+(summary.pending||0)+" 条。");
    body+=table([["编号","位置","原文/原意见","修改后","修改说明","处置状态"],...items.map(function(it,i){ return [it.id||("T"+(i+1)),it.location||it.locationLabel||"正文",it.before||it.originalFeedback||"",it.after||it.actionSummary||it.suggestion||"",it.reason||it.replyText||it.suggestion||"",it.status||it.decision||"已应用"]; })]);
    if(gates.length){ body+=para("【质检门禁】"); body+=table([["检查项","结果","说明"],...gates.map(function(g){return [g.name||g.id,g.skipped?"未启用":(g.passed?"通过":"未通过"),g.detail||""];})]); }
    var doc='<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>';
    var styles='<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:rFonts w:eastAsia="宋体" w:ascii="Times New Roman"/><w:sz w:val="22"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="30"/></w:rPr></w:style></w:styles>';
    var ct='<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>';
    var rels='<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
    var docRels='<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
    return zipEntries([part("[Content_Types].xml",ct),part("_rels/.rels",rels),part("word/document.xml",doc),part("word/styles.xml",styles),part("word/_rels/document.xml.rels",docRels)]);
  }
  function buildReport(opts){
    opts=opts||{};
    return {skillVersion:"1.0",mode:opts.mode||"refine_review",formatLinkage:opts.formatLinkage||"none",summary:opts.summary||{totalDirectives:(opts.items||[]).length},items:opts.items||[],gates:opts.gates||{checks:[]}};
  }
  function auditZip(opts){
    opts=opts||{};
    var commentsDoc=commentsDocx(opts);
    var response=responseDocx(opts);
    var report=buildReport(opts);
    return zipEntries([{name:"01_批注审阅版.docx",data:new Uint8Array(commentsDoc)},{name:"03_修改说明表.docx",data:new Uint8Array(response)},{name:"revision_report.json",data:te.encode(JSON.stringify(report,null,2))}]);
  }
  return {commentsDocx:commentsDocx,responseDocx:responseDocx,buildReport:buildReport,auditZip:auditZip};
});

