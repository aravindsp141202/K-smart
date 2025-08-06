// State & globals we keep around while the page is alive

  let allQuestions = [];       // All questions loaded from JSON.
  let filteredQuestions = [];  // Questions filtered by selected process area.
  let totalQuestions = 0;
  let currentPage = 1;         // One page per process area.
  let completedQuestions = 0;  // Count of saved questions in the current process.
  const rowData = {};          // Global state for saved responses.
  let lastTotalGaps = 0;
  const supplierParsed = {};   // For file parsed text.
  let activeElement = null;
  
  // implementation levels order.
  const implLevels = ["Not Implemented", "Partially Implemented", "Largely Implemented", "Fully Implemented"];
  
// these define which “left” process which must finish before  move on
const dependencies = {
    "Software Requirements Analysis": "Software Qualification Test (HIL Testing)",
    "Software Architectural Design": "Software Integration Test (MIL/ECU Integration Testing)",
    "Software Detailed Design and Unit Construction": "Software Unit Verification (SIL Testing)",
    "System Requirements Analysis": "System Qualification Test (HIL Testing)",
    "System Architectural Design": "System Integration Test (HIL Testing)"
  };
  
// Find the prerequisite process for any given processArea

  function getDependencyForProcess(processArea) {
    for (let left in dependencies) {
      if (dependencies[left] === processArea) {
        return left;
      }
    }
    return null;
  }
  
// Count up how many times each level was chosen
// on the “left” process, so we can find the majority.
  function computeMajorityImplementation(leftProcess) {
    const leftQuestions = allQuestions.filter(q => q.processArea === leftProcess);
    const counts = {};
    leftQuestions.forEach(q => {
      const saved = rowData[q.id];
      if (saved && saved.implementation_level) {
        const level = saved.implementation_level;
        counts[level] = (counts[level] || 0) + 1;
      }
    });
    let majorityLevel = null;
    let maxCount = 0;
    for (const level in counts) {
      if (counts[level] > maxCount) {
        maxCount = counts[level];
        majorityLevel = level;
      }
    }
    return majorityLevel;
  }
  
// Show a little toast popup in the bottom corner.
// type can be "error", "warning" or "success".
  function showNotification(message, type = "error") {
    const toastContainer = document.getElementById("toast-container");
    const toast = document.createElement("div");
    toast.className = "notification " + (type === "success" ? "success"
      : type === "warning" ? "warning" : "error");
    toast.textContent = message;
    toastContainer.appendChild(toast);
  
    setTimeout(() => {
      toast.classList.add("fade-out");
      setTimeout(() => { 
        toastContainer.removeChild(toast); 
      }, 500);
    }, 3000);
  }
  
// On page load, fetch questions.json and fill the dropdown.
// Then auto‑select the first process and render its table.
  async function populateProcessDropdown() {
    try {
      const response = await fetch("static/questions.json");
      if (!response.ok) throw new Error("Failed to load questions.json");
      allQuestions = await response.json();
  
      const processSet = new Set();
      allQuestions.forEach(q => { 
        if (q.processArea) processSet.add(q.processArea); 
      });
  
      const processDropdown = document.getElementById("processDropdown");
      processSet.forEach(area => {
        const option = document.createElement("option");
        option.value = area;
        option.textContent = area;
        processDropdown.appendChild(option);
      });
  
      if (processDropdown.options.length > 1) {
        processDropdown.selectedIndex = 1;
        filterQuestionsByProcess(processDropdown.value);
      }
    } catch (err) {
      console.error("Error populating process dropdown:", err);
    }
  }
  
  document.getElementById("processDropdown").addEventListener("change", (e) => {
    filterQuestionsByProcess(e.target.value);
  });
  
// When the user picks a process, check if they’ve
// finished its prereq, then show the dynamic table.
  function filterQuestionsByProcess(selectedArea) {
    const dependency = getDependencyForProcess(selectedArea);
    if (dependency) {
      const leftQuestions = allQuestions.filter(q => q.processArea === dependency);
      const incomplete = leftQuestions.filter(q => !rowData[q.id]);
      if (incomplete.length > 0) {
        showNotification(
          "Please complete all work products for '" + dependency + "' before proceeding to '" + selectedArea + "'.",
          "warning"
        );
        return;
      }
    }
  
    filteredQuestions = allQuestions.filter(q => q.processArea === selectedArea);
    totalQuestions = filteredQuestions.length;
    completedQuestions = filteredQuestions.filter(q => rowData[q.id]).length;
    generateDynamicTable();
    createFooterNav();
    updateProgressBarForProcess(selectedArea);
  }
  
// Build the HTML table of work products for the selected process area.
// Each row gets inputs, selects, upload buttons, etc.
  function generateDynamicTable() {
    const container = document.getElementById("page-dynamic");
    container.innerHTML = "";
  
    if (totalQuestions === 0) {
      container.innerHTML = "<p>No work products available for this process area.</p>";
      const currentProcess = document.getElementById("processDropdown").value;
      updateProgressBarForProcess(currentProcess);    }
  
    const table = document.createElement("table");
    table.className = "table-fixed w-full min-w-[600px] border border-gray-400";
  
    const thead = document.createElement("thead");
    thead.innerHTML = `
      <tr class="bg-slate-50 border border-gray-400">
        <th class="px-4 py-2 border">S.No</th>
        <th class="px-4 py-2 border">Work Products</th>
        <th class="px-4 py-2 border">Work Products Characteristics</th>
        <th class="px-4 py-2 border">Supplier Work Product</th>
        <th class="px-4 py-2 border">Supplier WP Parsed</th>
        <th class="px-4 py-2 border">Gaps</th>
        <th class="px-4 py-2 border">Implementation Level</th>
        <th class="px-4 py-2 border">Action Planned</th>
        <th class="px-4 py-2 border">Due Date</th>
        <th class="px-4 py-2 border">Status</th>
      </tr>`;
    table.appendChild(thead);
  
    const tbody = document.createElement("tbody");
    filteredQuestions.forEach(q => {
      const row = document.createElement("tr");
      row.id = "row-" + q.id;
      row.dataset.row = q.id;
      row.className = "border border-gray-300";
  
      // S.No 
      const tdNo = document.createElement("td");
      tdNo.className = "border p-2";
      tdNo.textContent = q.id;
      row.appendChild(tdNo);
  
      // Work Product (static DIV)
      const tdWP = document.createElement("td");
      tdWP.className = "border p-2";
      const wpDiv = document.createElement("div");
      wpDiv.id = "work-product-" + q.id;
      wpDiv.className = "p-2.5 bg-slate-100/50 rounded-lg text-slate-600 cursor-not-allowed";
      wpDiv.textContent = (rowData[q.id] && rowData[q.id].work_product) || q.workProduct || ("Work Product " + q.id);
      tdWP.appendChild(wpDiv);
      row.appendChild(tdWP);
  
      // WP Characteristics (readonly)
      const tdChar = document.createElement("td");
      tdChar.className = "border p-2";
      const taChar = document.createElement("textarea");
      taChar.id = "wp-char-preview-" + q.id;
      taChar.className = "w-full p-2.5 focus-box cursor-not-allowed";
      taChar.readOnly = true;
      taChar.style.height = "3.5rem";
      taChar.style.overflow = "hidden";
      taChar.style.resize = "none";
      taChar.value = (rowData[q.id] && rowData[q.id].work_product_characteristics) || q.workProductCharacteristics || "";
      taChar.setAttribute("data-original-value", taChar.value);
      tdChar.appendChild(taChar);
      row.appendChild(tdChar);
  
      // Supplier Work Product (editable)
      const tdSupplier = document.createElement("td");
      tdSupplier.className = "border p-2";
      const taSupplier = document.createElement("textarea");
      taSupplier.id = "supplier-work-product-" + q.id;
      taSupplier.className = "w-full p-2.5 bg-white border border-slate-200 rounded-lg focus-box";
      taSupplier.rows = "2";
      taSupplier.value = (rowData[q.id] && rowData[q.id].supplier_work_product) || "";
      taSupplier.placeholder = q.placeholderSupplier || ("Enter Supplier Work Product for Q" + q.id + "...");
  // Persist the green/red highlight on revisit:
      if (rowData[q.id] && rowData[q.id].match) {
        const m = rowData[q.id].match.toLowerCase();
        if (m.startsWith('match')) {
          taSupplier.classList.add('border-anim-green');
        } else {
          taSupplier.classList.add('border-anim-red');
        }
      }
      tdSupplier.appendChild(taSupplier);
      row.appendChild(tdSupplier);
  
      // Supplier WP Parsed (upload+preview)
      const tdParsed = document.createElement("td");
      tdParsed.className = "border p-2";
      const inputFile = document.createElement("input");
      inputFile.type = "file";
      inputFile.id = "supplierFileInput" + q.id;
      inputFile.accept = ".pdf,.doc,.docx,.xls,.xlsx";
      inputFile.style.display = "none";
      tdParsed.appendChild(inputFile);
  
      const btnUpload = document.createElement("button");
      btnUpload.id = "uploadClip" + q.id;
      btnUpload.className = "px-2 py-1 bg-white border border-slate-300 rounded hover:bg-slate-100";
      btnUpload.title = "Upload file";
      btnUpload.innerHTML = '<i class="fa fa-paperclip text-slate-600"></i>';
      tdParsed.appendChild(btnUpload);
  
      const btnPreview = document.createElement("button");
      btnPreview.id = "previewFile" + q.id;
      btnPreview.className = "px-3 py-1 bg-blue-600 text-white rounded ml-2";
      btnPreview.title = "Preview extracted text";
      btnPreview.innerText = "Preview";
      tdParsed.appendChild(btnPreview);
  
      row.appendChild(tdParsed);
  
      // Gaps (textarea; modal)
      const tdGaps = document.createElement("td");
      tdGaps.className = "border p-2";
      const taGaps = document.createElement("textarea");
      taGaps.id = "gaps-" + q.id;
      taGaps.className = "w-full p-2.5 bg-white border border-slate-200 rounded-lg focus-box";
      taGaps.value = (rowData[q.id] && rowData[q.id].gaps) || "";
      taGaps.placeholder = q.placeholderGaps || ("Gaps from backend for Q" + q.id + "...");
      taGaps.setAttribute("data-original-value", taGaps.value);
      tdGaps.appendChild(taGaps);
      row.appendChild(tdGaps);
  
      // Implementation Level (dropdown with 4 options)
      const tdImpl = document.createElement("td");
      tdImpl.className = "border p-2";
      const selectImpl = document.createElement("select");
      selectImpl.id = "implementation-level-" + q.id;
      selectImpl.className = "w-full p-2.5 bg-white border border-slate-200 rounded-lg focus-box";
      let optionsHtml = `<option value="">-- Select --</option>`;
      const currentProcess = document.getElementById("processDropdown").value;
      const dependency     = getDependencyForProcess(currentProcess);

      if (dependency) {
        // Dependent (right‑side) process: only up to the threshold
        const majority       = computeMajorityImplementation(dependency);
        const thresholdIndex = majority !== null ? implLevels.indexOf(majority) : -1;
        implLevels.forEach((level, idx) => {
          optionsHtml += `<option value="${level}">${level}</option>`;
        });
      } else {
        // Left‑side process: no restrictions, show all options enabled
        implLevels.forEach(level => {
          optionsHtml += `<option value="${level}">${level}</option>`;
        });
      }

      selectImpl.innerHTML = optionsHtml;
  
      if (rowData[q.id] && rowData[q.id].implementation_level) {
        selectImpl.value = rowData[q.id].implementation_level;
      }
      tdImpl.appendChild(selectImpl);
      row.appendChild(tdImpl);
  
      // Action Planned (textarea; modal)
      const tdAction = document.createElement("td");
      tdAction.className = "border p-2";
      const taAction = document.createElement("textarea");
      taAction.id = "action-planned-" + q.id;
      taAction.className = "w-full p-2.5 bg-white border border-slate-200 rounded-lg focus-box";
      taAction.placeholder = "Action plan from backend...";
      taAction.value = (rowData[q.id] && rowData[q.id].action_planned) || "";
      taAction.setAttribute("data-original-value", taAction.value);
      tdAction.appendChild(taAction);
      row.appendChild(tdAction);
  
      // Due Date
      const tdDate = document.createElement("td");
      tdDate.className = "border p-2";
      const inputDate = document.createElement("input");
      inputDate.type = "date";
      inputDate.id = "due-date-" + q.id;
      inputDate.className = "w-full p-2.5 bg-white border border-slate-200 rounded-lg";
      if (rowData[q.id] && rowData[q.id].due_date) {
        inputDate.value = rowData[q.id].due_date;
      }
      tdDate.appendChild(inputDate);
      row.appendChild(tdDate);
  
// Save Button (tick icon)
      const tdSave = document.createElement("td");
      tdSave.className = "border p-2 text-center";
      const btnSave = document.createElement("button");
      btnSave.id = "save-row-" + q.id;

      
      if (rowData[q.id] && rowData[q.id].status) {
        console.log("the status is",rowData[q.id].status);
        if (rowData[q.id].status === "warning") {
          // Persist yellow icon if status is 'warning'
          btnSave.innerHTML = '<i class="fa fa-exclamation-circle tick-btn text-yellow-500"></i>';
          btnSave.title = "Warning: This level exceeds the threshold.";
        } else if (rowData[q.id].status === "success") {
          // Persist green icon if status is 'success'
          btnSave.innerHTML = '<i class="fa fa-play-circle tick-btn text-green-500"></i>';
          btnSave.title = "Click to re-save (if needed)";
        } else {
          // Fallback (should not really happen)
          btnSave.innerHTML = '<i class="fa fa-play-circle tick-btn text-red-500"></i>';
          btnSave.title = "Click to save";
        }
      } else {
        //  no saved data for this row, use the default red icon.
        btnSave.innerHTML = '<i class="fa fa-play-circle tick-btn text-red-500"></i>';
        btnSave.title = "Click to save";
      }
      
      tdSave.appendChild(btnSave);
      row.appendChild(tdSave);
  
      tbody.appendChild(row);
    });
    table.appendChild(tbody);
    container.appendChild(table);
  
    const currentProcess = document.getElementById("processDropdown").value;
    updateProgressBarForProcess(currentProcess);    
    createFooterNav();
  
  // wire up file inputs and save buttons
  filteredQuestions.forEach(q => setupFileUpload(q.id));
    hookUpSaveButtons();
  }
  
  /********************************************
   * Footer Navigation
   ********************************************/
  function createFooterNav() {
    const footerNav = document.getElementById("footer-nav");
    footerNav.innerHTML = "";
    if (totalQuestions > 0) {
      const btn = document.createElement("button");
      btn.className = "px-3 py-1 rounded-lg border border-slate-200 hover:bg-slate-100";
      btn.textContent = "Page 1";
      btn.addEventListener("click", () => showDynamicPage());
      footerNav.appendChild(btn);
    }
  }
  
  function showDynamicPage() {
    currentPage = 1;
    const currentProcess = document.getElementById("processDropdown").value;
    updateProgressBarForProcess(currentProcess);
  }
  
// Keep track of how many you’ve saved vs. total, per process
const progressMap = {};
function updateProcessMap(procName) {
  // Filter questions belonging to the given process.
  const procQuestions = allQuestions.filter(q => q.processArea === procName);
  const total = procQuestions.length;
  const completed = procQuestions.filter(q => rowData[q.id]).length;
  progressMap[procName] = { total, completed };
  totalQuestions = total;
  completedQuestions = completed;
}

  // move the car icon along the track

 function updateProgressBarForProcess(procName) {
  updateProcessMap(procName);
  const { total, completed } = progressMap[procName] || { total: 0, completed: 0 };

  const label = document.getElementById("progress-label");
  label.textContent = `Saved ${completed} of ${total} Questions`;

  const trackEl = document.getElementById("carTrack");
  const carIcon = document.getElementById("carIcon");
  const raceFlag = document.getElementById("raceFlag");

  const trackRect = trackEl.getBoundingClientRect();
  const iconRect  = carIcon.getBoundingClientRect();
  const usableWidth = trackRect.width - iconRect.width;

  // Computing position
  let leftPos = 0;
  if (total > 0) {
    const fraction = completed / total;
    if (completed === total) {
      // pin to very end
      leftPos = usableWidth;
      raceFlag.style.display = "block";
    } else {
      // anywhere in between
      leftPos = fraction * usableWidth;
      raceFlag.style.display = "none";
    }
  } else {
    raceFlag.style.display = "none";
  }

  // 5) Apply
  carIcon.style.left = `${leftPos}px`;
}
// File upload + preview logic

function setupFileUpload(rowNum) {
    const fileInput     = document.getElementById(`supplierFileInput${rowNum}`);
    const uploadClip    = document.getElementById(`uploadClip${rowNum}`);
    const previewButton = document.getElementById(`previewFile${rowNum}`);
    if (!previewButton) return console.warn(`No preview button for row ${rowNum}`);
  
    // — if we've already parsed once, turn it back on immediately —
    const hasParsed = Boolean(supplierParsed[rowNum]);
    if (hasParsed) {
      previewButton.disabled = false;
      previewButton.classList.remove('bg-gray-300','text-gray-500','cursor-not-allowed');
      previewButton.classList.add('bg-blue-600','text-white','cursor-pointer');
    } else {
      previewButton.disabled = true;
      previewButton.classList.remove('bg-blue-600','text-white','cursor-pointer');
      previewButton.classList.add('bg-gray-300','text-gray-500','cursor-not-allowed');
    }
  
    //  “paperclip” icon to open the file picker
    uploadClip?.addEventListener("click", () => fileInput?.click());
  
    // when a new file arrives, parse it & flip the Preview button on
    fileInput?.addEventListener("change", async () => {
      if (!fileInput.files[0]) return;
      const formData = new FormData();
      formData.append("file", fileInput.files[0]);
  
      try {
        const res  = await fetch("/files/parsefile", { method: "POST", body: formData });
        if (!res.ok) throw new Error(`Status ${res.status}`);
        const data = await res.json();
        if (data.error) {
          showNotification(`Error parsing file: ${data.error}`, "error");
          return;
        }
        supplierParsed[rowNum] = data.extracted_text || "";
  
        // now that we have text, enable Preview
        previewButton.disabled = false;
        previewButton.classList.remove('bg-gray-300','text-gray-500','cursor-not-allowed');
        previewButton.classList.add('bg-blue-600','text-white','cursor-pointer');
      } catch (err) {
        console.error(err);
        showNotification(`Failed to parse file for row ${rowNum}.`, "error");
      }
    });
  
    // finally: show modal when Preview is clicked
    previewButton.addEventListener("click", () => {
      if (previewButton.disabled) return;
      activeElement         = null;
      modalTextarea.value   = supplierParsed[rowNum];
      modalTextarea.readOnly = true;
      modalOverlay.classList.remove("hidden");
      modalOverlay.style.display = "flex";
      modalContainer.style.position  = "fixed";
      modalContainer.style.top       = "50%";
      modalContainer.style.left      = "50%";
      modalContainer.style.transform = "translate(-50%, -50%)";
    });
  }
// Attach save‑row handlers

  function hookUpSaveButtons() {
    filteredQuestions.forEach(q => {
      const btn = document.getElementById("save-row-" + q.id);
      if (btn) {
        btn.addEventListener("click", () => saveRow("row-" + q.id));
      }
    });
  }
  
// Send everything off to /analyze, update the UI,
// then save the rowData in memory.
  async function saveRow(rowId) {
    const row = document.getElementById(rowId);
    const sNo = row.dataset.row;
  
    // user data
    const workProduct = (document.getElementById("work-product-" + sNo)?.textContent || "").trim();
    const wpCharacteristics = (row.querySelector("#wp-char-preview-" + sNo)?.value || "").trim();
    const supplierWP = (row.querySelector("#supplier-work-product-" + sNo)?.value || "").trim();
    const dueDate = (row.querySelector("#due-date-" + sNo)?.value || "");
    const fileParsedText = supplierParsed[sNo] || "";
  
    const implElem = row.querySelector("#implementation-level-" + sNo);
    let userSelectedLevel = implElem.value;
  
    // Preparing the payload
    const payload = {
      s_no: sNo,
      work_product: workProduct,
      work_product_characteristics: wpCharacteristics,
      supplier_work_product: supplierWP,
      supplier_wp_parsed: fileParsedText,
      due_date: dueDate
    };
  
  
    try {
      const response = await fetch("/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (!response.ok) {
        throw new Error("Request failed with status " + response.status);
      }
      const data = await response.json();
  
      if (data.error) {
        showNotification("Error from backend: " + data.error, "error");
        return;
      }
      //Updating Gaps
      const gapsElem = row.querySelector("#gaps-" + sNo);
      if (Array.isArray(data.gaps)) {
        gapsElem.value = data.gaps.join("\n");
      } else {
        gapsElem.value = data.gaps || "";
      }
      gapsElem.setAttribute("data-original-value", gapsElem.value);
      gapsElem.classList.remove("bg-red-50", "ring-2", "ring-red-300");
      gapsElem.classList.add("fade-in");
      setTimeout(() => gapsElem.classList.remove("fade-in"), 5000);
  
      //   override user’s level with backend level
      if (data.implementation_level) {
        implElem.value = data.implementation_level.trim();
        userSelectedLevel = implElem.value; // final level after backend override
      }
  
      // final threshold check with the final actual level
      let warningCondition = false;
      const currentProcess = document.getElementById("processDropdown").value;
      const dependency = getDependencyForProcess(currentProcess);
      if (dependency && userSelectedLevel) {
        const majority = computeMajorityImplementation(dependency);
        if (majority !== null) {
          const thresholdIndex = implLevels.indexOf(majority);
          const selectedIndex = implLevels.indexOf(userSelectedLevel);
          if (selectedIndex > thresholdIndex) {
            warningCondition = true;
          }
        }
      }
  
      // Update Action Planned
      const actElem = row.querySelector("#action-planned-" + sNo);
      if (Array.isArray(data.action_planned)) {
        actElem.value = data.action_planned.join("\n");
      } else {
        actElem.value = data.action_planned || "";
      }
      actElem.setAttribute("data-original-value", actElem.value);
      actElem.classList.remove("bg-red-50", "ring-2", "ring-red-300");
      actElem.classList.add("fade-in");
      setTimeout(() => actElem.classList.remove("fade-in"), 5000);
  
      // Animating typed Supplier WP if there's a match
      const typedEl = row.querySelector("#supplier-work-product-" + sNo);
      typedEl.classList.remove("border-anim-green", "border-anim-red");
      if ((data.match || "").toLowerCase().startsWith("match")) {
        typedEl.classList.add("border-anim-green");
      } else {
        typedEl.classList.add("border-anim-red");
      }
  
      // Final Tick Button Appearance
      const btnSave = document.getElementById("save-row-" + sNo);
      if (warningCondition && btnSave.getAttribute("data-warning") !== "true") {
        // clone the button to remove any existing saveRow handler
        const newBtn = btnSave.cloneNode(true);
        newBtn.setAttribute("data-warning", "true");
        newBtn.innerHTML = '<i class="fa fa-exclamation-circle tick-btn text-yellow-500"></i>';
        newBtn.title = "Click for details: This level exceeds the threshold!";
        newBtn.addEventListener("click", (e) => {
          modalTextarea.value =
            "Warning: The chosen implementation level (“" + userSelectedLevel + "”) " +
            "exceeds the threshold from the dependent process (“" + dependency + "”).";
          modalTextarea.readOnly = true;
          modalOverlay.classList.remove("hidden");
          modalOverlay.style.display = "flex";
          modalContainer.style.position = "fixed";
          modalContainer.style.top = "50%";
          modalContainer.style.left = "50%";
          modalContainer.style.transform = "translate(-50%, -50%)";
          e.stopPropagation(); // prevent falling through to a saveRow call
        });
        btnSave.parentNode.replaceChild(newBtn, btnSave);
        rowData[sNo] = { ...rowData[sNo], status: "warning" };
      } else if (!warningCondition) {
        // normal (green) state
        btnSave.innerHTML = '<i class="fa fa-play-circle tick-btn text-green-500"></i>';
        btnSave.title = "Click to save";
        btnSave.onclick = () => saveRow("row-" + sNo);
        btnSave.removeAttribute("data-warning");
        rowData[sNo] = { ...rowData[sNo], status: "success" };
      }
      //  Marking tje question as completed
      completedQuestions = Math.max(completedQuestions, +sNo);
      updateProgressBarForProcess(currentProcess);  
    // Save data in rowData including the persisted status.
      rowData[sNo] = {
        work_product: workProduct,
        work_product_characteristics: wpCharacteristics,
        supplier_work_product: supplierWP,
        gaps: gapsElem.value,
        implementation_level: implElem.value,
        action_planned: actElem.value,
        due_date: dueDate,
        match: data.match,
        // Persist the status: "warning" if threshold was exceeded; otherwise "success".
        status: warningCondition ? "warning" : "success"
      };

    updateProgressBarForProcess(currentProcess);
    updateDashboard();
      
    } catch (err) {
      console.error("Error calling backend:", err);
      showNotification("Failed to save. Please check console for details.", "error");
    }
  }
  
// Rerender the little gaps dashboard at the top
// of the page, showing the total gaps and a list of work products.
  function updateDashboard() {
    let totalGaps = 0;
    const dashDetails = document.getElementById("dashboard-details");
    const rowKeys = Object.keys(rowData).sort((a, b) => a - b);
  
    if (rowKeys.length === 0) {
      dashDetails.innerHTML = `
        <tr>
          <td colspan="3" class="px-4 py-3 border text-slate-600 text-sm italic">No data yet.</td>
        </tr>`;
      animateCountUp(document.getElementById("dashboard-total-gaps"), lastTotalGaps, 0);
      lastTotalGaps = 0;
      return;
    }
  
    let tableRows = "";
    rowKeys.forEach(key => {
      const rd = rowData[key];
      const gapLines = rd.gaps ? rd.gaps.split("\n").map(l => l.trim()).filter(Boolean) : [];
      const gapCount = gapLines.length;
      totalGaps += gapCount;
      const wpName = rd.work_product || `Row ${key}`;
      const implLevel = rd.implementation_level || "(None)";
      tableRows += `
        <tr data-sno="${key}" class="dashboard-row border border-gray-300 cursor-pointer">
          <td class="px-4 py-3 border text-slate-600">${wpName}</td>
          <td class="px-4 py-3 border text-slate-600">${gapCount}</td>
          <td class="px-4 py-3 border text-slate-600">${implLevel}</td>
        </tr>`;
    });
  
    dashDetails.innerHTML = tableRows;
    animateCountUp(document.getElementById("dashboard-total-gaps"), lastTotalGaps, totalGaps);
    lastTotalGaps = totalGaps;
    // click any row to see that row’s gaps

    document.querySelectorAll("#dashboard-details tr.dashboard-row").forEach(row => {
      row.addEventListener("click", function() {
        const sno = this.getAttribute("data-sno");
        const rd = rowData[sno];
        modalTextarea.value = rd.gaps || "No gaps available.";
        modalTextarea.readOnly = true;
        modalOverlay.classList.remove("hidden");
        modalOverlay.style.display = "flex";
        modalContainer.style.left = "50%";
        modalContainer.style.top = "50%";
        modalContainer.style.transform = "translate(-50%, -50%)";
      });
    });
  }
  
// Count‑up animation helper

  function animateCountUp(element, start, end, duration = 1000) {
    let startTime = performance.now();
    function animate(currentTime) {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const currentVal = Math.floor(start + (end - start) * progress);
      element.textContent = currentVal;
      if (progress < 1) {
        requestAnimationFrame(animate);
      } else {
        element.classList.add("animate-pop");
        setTimeout(() => { element.classList.remove("animate-pop"); }, 700);
      }
    }
    requestAnimationFrame(animate);
  }
  
// Everywhere we click on a focus-box (textarea),
// open the same modal in the center of the screen.
  document.body.addEventListener("click", function(e) {
    const target = e.target;
    if (
      target.classList.contains("focus-box") &&
      target.tagName.toLowerCase() !== "select" &&
      !target.id.startsWith("supplier-work-product")
    ) {
      activeElement = target;
      modalTextarea.value    = target.value || "";
      modalTextarea.readOnly = target.hasAttribute("readonly");
  
      modalOverlay.classList.remove("hidden");
      modalOverlay.style.display = "flex";
  
      // center the modal
      modalContainer.style.position  = "fixed";
      modalContainer.style.top       = "50%";
      modalContainer.style.left      = "50%";
      modalContainer.style.transform = "translate(-50%, -50%)";
    }
  });
  
  const modalOverlay = document.getElementById("modalOverlay");
  const modalContainer = document.getElementById("modalContainer");
  const modalClose = document.getElementById("modalClose");
  const modalTextarea = document.getElementById("modalTextarea");
  const modalHeader = document.getElementById("modalHeader");
  // clicking the “X” closes it and writes back to the original field

  modalClose.addEventListener("click", () => {
    modalOverlay.classList.add("hidden");
    modalOverlay.style.display = "none";
    if (!activeElement) return;
    const newVal = modalTextarea.value;
    if (!activeElement.hasAttribute("readonly")) {
      activeElement.value = newVal;
    }
    if (
      activeElement.id.startsWith("wp-char-preview") ||
      activeElement.id.startsWith("gaps")) {
      const originalVal = activeElement.getAttribute("data-original-value") || "";
      if (newVal !== originalVal) {
        activeElement.classList.add("bg-red-50", "ring-2", "ring-red-300");
      } else {
        activeElement.classList.remove("bg-red-50", "ring-2", "ring-red-300");
      }
    }
  });
  // clicking outside the modal closes it

  modalOverlay.addEventListener("click", (e) => {
    if (e.target === modalOverlay) {
      modalOverlay.classList.add("hidden");
      modalOverlay.style.display = "none";
    }
  });
  
   //INITIALIZATION: JSON FETCH & TABLE RENDER
  document.addEventListener("DOMContentLoaded", async () => {
    try {
      const response = await fetch("static/questions.json");
      if (!response.ok) throw new Error("Failed to load questions.json");
      allQuestions = await response.json();
      populateProcessDropdown();
    } catch (err) {
      console.error("Error fetching or updating from JSON:", err);
    }
  });