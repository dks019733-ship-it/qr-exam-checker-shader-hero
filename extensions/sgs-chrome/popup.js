const button=document.getElementById("inspect");
const status=document.getElementById("status");
const input=document.getElementById("payload");
button.addEventListener("click",async()=>{
  status.textContent="";
  let payload;
  try{
    payload=JSON.parse(input.value);
    if(payload?.schema!=="ngankhongkhru.sgs-transfer.v1"||!Array.isArray(payload.students)||payload.students.length===0)throw new Error("รูปแบบข้อมูลไม่ถูกต้อง กรุณาคัดลอกจากหน้าเตรียมคะแนนอีกครั้ง");
    if(payload.students.length>1000)throw new Error("จำนวนรายชื่อนักเรียนเกินขอบเขตที่รองรับ");
  }catch(error){status.textContent=error instanceof Error?error.message:"อ่านข้อมูลไม่สำเร็จ";return;}
  button.disabled=true;
  try{
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    if(!tab?.id||!tab.url?.startsWith("https://sgs.bopp-obec.info/sgs/"))throw new Error("กรุณาเปิดหน้าตารางคะแนน SGS ในแท็บปัจจุบันก่อน");
    await chrome.scripting.executeScript({target:{tabId:tab.id},files:["transfer-core.js","content.js"]});
    await chrome.tabs.sendMessage(tab.id,{type:"SGS_SCORE_TRANSFER_OPEN",payload});
    status.textContent="เปิดหน้าตรวจสอบในแท็บ SGS แล้ว";
  }catch(error){status.textContent=error instanceof Error?error.message:"เชื่อมต่อหน้า SGS ไม่สำเร็จ";}
  finally{button.disabled=false;}
});
