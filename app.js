"use strict";

function sendMessage() {
  try {
    const messageInput = document.getElementById("message");

    if (!messageInput) {
      console.error("រកមិនឃើញប្រអប់ message");
      return;
    }

    const message = messageInput.value.trim();

    if (!message) {
      alert("សូមសរសេរសំណួរជាមុនសិន។");
      return;
    }

    alert(
      "KigKong AI កំពុងរៀបចំប្រព័ន្ធ AI។\n" +
      "មុខងារ Chat នឹងត្រូវបានភ្ជាប់នៅជំហានបន្ទាប់។"
    );
  } catch (error) {
    console.error("sendMessage error:", error);
    alert("មានបញ្ហាកើតឡើង។ សូមព្យាយាមម្ដងទៀត។");
  }
}
