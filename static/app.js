const API_BASE = '/api';

const resourceConfigs = {
  suppliers: {
    label: 'Suppliers',
    endpoint: '/suppliers',
    keyField: 'SupplierID',
    editable: true,
    columns: ['SupplierID', 'Name', 'Phone', 'City'],
    editFields: ['Name', 'Phone', 'City'],
    filters: [{ name: 'city', label: 'City', placeholder: 'Shanghai' }],
  },
  products: {
    label: 'Products',
    endpoint: '/products',
    keyField: 'SKU',
    editable: true,
    columns: ['SKU', 'Name', 'Category', 'UnitWeight', 'SupplierID'],
    editFields: ['Name', 'Category', 'UnitWeight', 'SupplierID'],
    filters: [
      { name: 'category', label: 'Category', placeholder: 'Electronics' },
      { name: 'supplier_id', label: 'Supplier', placeholder: 'S001' },
    ],
  },
  bins: {
    label: 'Bins',
    endpoint: '/bins',
    keyField: 'BinID',
    editable: true,
    columns: ['BinID', 'Zone', 'MaxCapacity'],
    editFields: ['Zone', 'MaxCapacity'],
    filters: [{ name: 'zone', label: 'Zone', placeholder: 'A' }],
  },
  inventory: {
    label: 'Inventory',
    endpoint: '/inventory',
    keyField: null,
    columns: ['SKU', 'BinID', 'Quantity'],
    filters: [
      { name: 'sku', label: 'SKU', placeholder: 'P001' },
      { name: 'bin', label: 'Bin', placeholder: 'BIN-A01' },
    ],
  },
  robots: {
    label: 'Robots',
    endpoint: '/robots',
    keyField: 'RobotID',
    editable: true,
    columns: ['RobotID', 'Model', 'CurrentStatus'],
    editFields: ['Model', 'CurrentStatus'],
    filters: [{ name: 'status', label: 'Status', placeholder: 'Idle' }],
  },
  orders: {
    label: 'Orders',
    endpoint: '/orders',
    keyField: 'OrderID',
    editable: false,
    columns: ['OrderID', 'CustomerID', 'Status', 'CreatedAt'],
    filters: [
      { name: 'status', label: 'Status', placeholder: 'Pending' },
      { name: 'customer_id', label: 'Customer', placeholder: 'C001' },
    ],
  },
};

const state = {
  selectedResource: 'suppliers',
  rows: [],
  selectedRow: null,
};

const orderItemFields = {
  sku: document.querySelector('input[name="orderItemSKU"]'),
  quantity: document.querySelector('input[name="orderItemQuantity"]'),
};

const elements = {
  statsGrid: document.getElementById('stats-grid'),
  resourceSelect: document.getElementById('resource-select'),
  filterBar: document.getElementById('filter-bar'),
  tableHead: document.getElementById('table-head'),
  tableBody: document.getElementById('table-body'),
  detailView: document.getElementById('detail-view'),
  activityLog: document.getElementById('activity-log'),
  recordEditorFields: document.getElementById('record-editor-fields'),
  recordEditorHint: document.getElementById('record-editor-hint'),
  recordDelete: document.getElementById('record-delete'),
  orderActionsHint: document.getElementById('order-actions-hint'),
  orderSubmit: document.getElementById('order-submit'),
  orderCancel: document.getElementById('order-cancel'),
  orderDelete: document.getElementById('order-delete'),
  orderItemAdd: document.getElementById('order-item-add'),
  orderItemUpsert: document.getElementById('order-item-upsert'),
  orderItemDelete: document.getElementById('order-item-delete'),
  llmQueryForm: document.getElementById('llm-query-form'),
  llmPrompt: document.getElementById('llm-prompt'),
  llmResultMeta: document.getElementById('llm-result-meta'),
  llmResult: document.getElementById('llm-result'),
  llmExampleSuppliers: document.getElementById('llm-example-suppliers'),
  llmExampleInventory: document.getElementById('llm-example-inventory'),
};

function logMessage(message, ok = true) {
  const item = document.createElement('div');
  item.className = `log-item ${ok ? 'ok' : 'fail'}`;
  item.innerHTML = `<strong>${ok ? 'Success' : 'Error'}</strong><div>${escapeHtml(message)}</div>`;
  elements.activityLog.prepend(item);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

async function apiFetch(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = text;
  }

  if (!response.ok) {
    const message = payload && payload.error ? payload.error : response.statusText;
    throw new Error(message);
  }

  return payload;
}

function formatValue(value) {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  if (Array.isArray(value)) {
    return `${value.length} items`;
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
}

function refreshCurrentView() {
  return Promise.all([loadDashboard(), loadResource(state.selectedResource)]);
}

function getOrderItemPayload() {
  return {
    sku: orderItemFields.sku.value.trim(),
    quantity: Number(orderItemFields.quantity.value),
  };
}

function getSelectedOrderId() {
  return state.selectedRow && state.selectedResource === 'orders' ? state.selectedRow.OrderID : null;
}

async function mutate(path, method, body) {
  return apiFetch(path, {
    method,
    body: body ? JSON.stringify(body) : undefined,
  });
}

function isEditableResource(resourceName) {
  return Boolean(resourceConfigs[resourceName] && resourceConfigs[resourceName].editable);
}

function getSelectedKey() {
  const config = resourceConfigs[state.selectedResource];
  if (!state.selectedRow || !config.keyField) {
    return null;
  }
  return state.selectedRow[config.keyField] ?? null;
}

function summarizeRows(rows) {
  return [
    { label: 'Suppliers', value: rows.suppliers.length },
    { label: 'Products', value: rows.products.length },
    { label: 'Bins', value: rows.bins.length },
    { label: 'Inventory', value: rows.inventory.length },
    { label: 'Robots', value: rows.robots.length },
    { label: 'Orders', value: rows.orders.length },
  ];
}

function renderStats(rows) {
  elements.statsGrid.innerHTML = '';
  for (const item of summarizeRows(rows)) {
    const card = document.createElement('div');
    card.className = 'stat-card';
    card.innerHTML = `<span class="label">${item.label}</span><strong>${item.value}</strong>`;
    elements.statsGrid.appendChild(card);
  }
}

function renderTableNotice(message) {
  const config = resourceConfigs[state.selectedResource];
  elements.tableHead.innerHTML = `<tr>${config.columns.map((column) => `<th>${column}</th>`).join('')}</tr>`;
  elements.tableBody.innerHTML = `<tr><td colspan="${config.columns.length}">${escapeHtml(message)}</td></tr>`;
}

function renderLlmResult(payload) {
  if (!payload) {
    elements.llmResultMeta.textContent = 'No query generated yet.';
    elements.llmResult.textContent = 'Submit a prompt to see the generated JSON here.';
    return;
  }

  const status = payload.valid_request ? 'Valid request' : 'Rejected request';
  elements.llmResultMeta.textContent = `${status} · ${payload.fields.length} field(s)`;
  elements.llmResult.textContent = JSON.stringify(payload, null, 2);
}

function clearRecordEditor(message) {
  elements.recordEditorFields.innerHTML = '';
  elements.recordEditorHint.textContent = message;
  elements.recordDelete.disabled = true;
}

function setOrderActionState(enabled, orderId = '') {
  elements.orderActionsHint.textContent = enabled
    ? `当前订单: ${orderId}`
    : '选择订单后可执行 submit / cancel / delete。';
  elements.orderSubmit.disabled = !enabled;
  elements.orderCancel.disabled = !enabled;
  elements.orderDelete.disabled = !enabled;
  elements.orderItemAdd.disabled = !enabled;
  elements.orderItemUpsert.disabled = !enabled;
  elements.orderItemDelete.disabled = !enabled;
}

function renderResourceSelect() {
  elements.resourceSelect.innerHTML = '';
  for (const [key, config] of Object.entries(resourceConfigs)) {
    const option = document.createElement('option');
    option.value = key;
    option.textContent = config.label;
    if (key === state.selectedResource) {
      option.selected = true;
    }
    elements.resourceSelect.appendChild(option);
  }
}

function renderFilters() {
  const config = resourceConfigs[state.selectedResource];
  elements.filterBar.innerHTML = '';

  for (const filter of config.filters) {
    const input = document.createElement('input');
    input.name = filter.name;
    input.placeholder = filter.label;
    input.dataset.filterName = filter.name;
    input.title = filter.placeholder;
    elements.filterBar.appendChild(input);
  }
}

function buildQueryString() {
  const params = new URLSearchParams();
  elements.filterBar.querySelectorAll('input').forEach((input) => {
    if (input.value.trim()) {
      params.set(input.dataset.filterName, input.value.trim());
    }
  });
  const query = params.toString();
  return query ? `?${query}` : '';
}

function renderTable(rows) {
  const config = resourceConfigs[state.selectedResource];
  elements.tableHead.innerHTML = `<tr>${config.columns.map((column) => `<th>${column}</th>`).join('')}</tr>`;
  elements.tableBody.innerHTML = '';

  if (!rows.length) {
    elements.tableBody.innerHTML = `<tr><td colspan="${config.columns.length}">No records found.</td></tr>`;
    return;
  }

  rows.forEach((row) => {
    const tr = document.createElement('tr');
    tr.className = row === state.selectedRow ? 'is-selected' : '';
    tr.innerHTML = config.columns.map((column) => `<td>${escapeHtml(formatValue(row[column]))}</td>`).join('');
    tr.addEventListener('click', () => {
      selectRow(row);
    });
    elements.tableBody.appendChild(tr);
  });
}

function createInput(field, value = '') {
  const label = document.createElement('label');
  label.textContent = field;

  const input = field === 'Items' ? document.createElement('textarea') : document.createElement('input');
  input.name = field;
  if (input.tagName === 'TEXTAREA') {
    input.rows = 4;
    input.value = value ? JSON.stringify(value) : '';
  } else {
    input.value = value ?? '';
  }

  label.appendChild(input);
  return label;
}

function fillEditableFields(fields, row) {
  elements.recordEditorFields.innerHTML = '';
  fields.forEach((field) => {
    elements.recordEditorFields.appendChild(createInput(field, row[field]));
  });
}

function renderRecordEditor() {
  const config = resourceConfigs[state.selectedResource];

  if (!state.selectedRow || !isEditableResource(state.selectedResource)) {
    clearRecordEditor('选择一条可编辑记录后，这里会自动显示字段。');
    return;
  }

  const keyValue = getSelectedKey();
  elements.recordEditorHint.textContent = `${config.label} ${config.keyField}: ${keyValue}`;
  elements.recordDelete.disabled = false;

  fillEditableFields(config.editFields || [], state.selectedRow);
}

function renderOrderActions() {
  const isOrder = state.selectedResource === 'orders' && state.selectedRow;
  const orderId = isOrder ? state.selectedRow.OrderID : '';
  setOrderActionState(isOrder, orderId);
}

function selectRow(row) {
  state.selectedRow = row;
  elements.detailView.textContent = JSON.stringify(row, null, 2);
  renderTable(state.rows);
  renderRecordEditor();
  renderOrderActions();
}

async function loadResource(resourceName = state.selectedResource) {
  state.selectedResource = resourceName;
  state.selectedRow = null;
  renderResourceSelect();
  renderFilters();
  renderRecordEditor();
  renderOrderActions();
  const config = resourceConfigs[resourceName];
  try {
    const rows = await apiFetch(`${config.endpoint}${buildQueryString()}`);
    state.rows = Array.isArray(rows) ? rows : [];
    renderTable(state.rows);
    logMessage(`Loaded ${config.label.toLowerCase()} (${state.rows.length} records).`);
  } catch (error) {
    state.rows = [];
    renderTableNotice(`Failed to load ${config.label.toLowerCase()}: ${error.message}`);
    throw error;
  }
}

async function loadDashboard() {
  const results = await Promise.allSettled(
    Object.values(resourceConfigs).map((config) => apiFetch(config.endpoint))
  );
  const rows = {
    suppliers: [],
    products: [],
    bins: [],
    inventory: [],
    robots: [],
    orders: [],
  };
  const labels = Object.keys(resourceConfigs);

  results.forEach((result, index) => {
    const resourceName = labels[index];
    if (result.status === 'fulfilled') {
      rows[resourceName] = Array.isArray(result.value) ? result.value : [];
      return;
    }

    logMessage(`Failed to load ${resourceConfigs[resourceName].label.toLowerCase()}: ${result.reason.message}`, false);
  });

  renderStats(rows);
}

function formDataToObject(form) {
  const data = new FormData(form);
  return Object.fromEntries(data.entries());
}

function parseNumericFields(data, fields) {
  for (const field of fields) {
    if (data[field] !== undefined && data[field] !== '') {
      data[field] = Number(data[field]);
    }
  }
  return data;
}

function parseOrderItems(rawItems) {
  return rawItems.map((item) => ({
    SKU: item.SKU,
    Quantity: Number(item.Quantity),
  }));
}

function resetAndRefresh(form) {
  form.reset();
  return refreshCurrentView();
}

const mutationHandlers = {
  'supplier-create': async (data) => mutate('/suppliers', 'POST', data),
  'product-create': async (data) => {
    parseNumericFields(data, ['UnitWeight']);
    return mutate('/products', 'POST', data);
  },
  'bin-create': async (data) => {
    parseNumericFields(data, ['MaxCapacity']);
    return mutate('/bins', 'POST', data);
  },
  'robot-create': async (data) => mutate('/robots', 'POST', data),
  'inventory-set': async (data) => {
    parseNumericFields(data, ['Quantity']);
    return mutate('/inventory', 'POST', data);
  },
  'inventory-move': async (data) => {
    parseNumericFields(data, ['Quantity']);
    return mutate('/inventory/move', 'POST', data);
  },
  'order-create': async (data) => {
    data.Items = parseOrderItems(JSON.parse(data.Items));
    return mutate('/orders', 'POST', data);
  },
  'inventory-flow': async (data) => {
    const endpoint = data.mode === 'outbound' ? '/outbound' : '/inbound';
    delete data.mode;
    parseNumericFields(data, ['Quantity']);
    return mutate(endpoint, 'POST', data);
  },
};

async function handleFormSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const action = form.dataset.action;
  const data = formDataToObject(form);

  try {
    const handler = mutationHandlers[action];
    if (!handler) {
      throw new Error(`Unsupported action: ${action}`);
    }

    await handler(data);
    logMessage(`${action} completed successfully.`);
    await resetAndRefresh(form);
  } catch (error) {
    logMessage(error.message, false);
  }
}

async function deleteSelectedRecord() {
  const config = resourceConfigs[state.selectedResource];
  const keyValue = getSelectedKey();
  if (!config || !config.editable || !keyValue) {
    logMessage('请选择可删除的记录。', false);
    return;
  }

  try {
    await mutate(`${config.endpoint}/${encodeURIComponent(keyValue)}`, 'DELETE');
    logMessage(`${config.label} deleted.`);
    await refreshCurrentView();
  } catch (error) {
    logMessage(error.message, false);
  }
}

async function runOrderAction(path, body = null) {
  const orderId = getSelectedOrderId();
  if (!orderId) {
    logMessage('请选择一个订单。', false);
    return;
  }

  try {
    await mutate(`/orders/${encodeURIComponent(orderId)}${path}`, 'POST', body);
    logMessage(`Order ${path.replace('/', '') || 'action'} completed.`);
    await refreshCurrentView();
  } catch (error) {
    logMessage(error.message, false);
  }
}

async function deleteOrderItem() {
  const { sku } = getOrderItemPayload();
  const orderId = getSelectedOrderId();
  if (!orderId || !sku) {
    logMessage('请选择订单并填写 SKU。', false);
    return;
  }

  try {
    await mutate(`/orders/${encodeURIComponent(orderId)}/items/${encodeURIComponent(sku)}`, 'DELETE');
    logMessage('Order item deleted.');
    await refreshCurrentView();
  } catch (error) {
    logMessage(error.message, false);
  }
}

async function upsertOrderItem(mode) {
  const { sku, quantity } = getOrderItemPayload();
  const orderId = getSelectedOrderId();
  if (!orderId || !sku || !Number.isFinite(quantity) || quantity <= 0) {
    logMessage('请选择订单并填写有效的 SKU 和 Quantity。', false);
    return;
  }

  try {
    if (mode === 'add') {
      await mutate(`/orders/${encodeURIComponent(orderId)}/items`, 'POST', { SKU: sku, Quantity: quantity });
    } else {
      await mutate(`/orders/${encodeURIComponent(orderId)}/items/${encodeURIComponent(sku)}`, 'PUT', {
        Quantity: quantity,
      });
    }
    logMessage(`Order item ${mode === 'add' ? 'added' : 'updated'}.`);
    await refreshCurrentView();
  } catch (error) {
    logMessage(error.message, false);
  }
}

async function handleLlmSubmit(event) {
  event.preventDefault();
  const prompt = elements.llmPrompt.value.trim();
  if (!prompt) {
    logMessage('请输入一个仓库相关的自然语言问题。', false);
    return;
  }

  try {
    const result = await mutate('/llm/query', 'POST', { prompt });
    renderLlmResult(result);
    if (!result.valid_request) {
      logMessage('LLM 拒绝了这个请求，因为它不是只读仓库查询。', false);
      return;
    }
    logMessage('LLM query generated successfully.');
  } catch (error) {
    renderLlmResult(null);
    logMessage(error.message, false);
  }
}

function wireForms() {
  document.querySelectorAll('.form-card').forEach((form) => {
    if (form.id !== 'record-editor') {
      form.addEventListener('submit', handleFormSubmit);
    }
  });

  const recordEditor = document.getElementById('record-editor');
  recordEditor.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const config = resourceConfigs[state.selectedResource];
    const keyValue = getSelectedKey();
    if (!config || !config.editable || !keyValue) {
      logMessage('请选择可编辑记录。', false);
      return;
    }

    try {
      const body = formDataToObject(form);
      parseNumericFields(body, ['UnitWeight', 'MaxCapacity']);
      await mutate(`${config.endpoint}/${encodeURIComponent(keyValue)}`, 'PUT', body);
      logMessage(`${config.label} updated.`);
      await refreshCurrentView();
    } catch (error) {
      logMessage(error.message, false);
    }
  });
}

function wireBrowserControls() {
  elements.resourceSelect.addEventListener('change', async (event) => {
    await loadResource(event.target.value);
  });

  document.getElementById('refresh-resource').addEventListener('click', async () => {
    await loadResource(state.selectedResource);
  });

  document.getElementById('refresh-all').addEventListener('click', async () => {
    await refreshCurrentView();
    logMessage('Refreshed all panels.');
  });

  elements.recordDelete.addEventListener('click', deleteSelectedRecord);
  elements.orderSubmit.addEventListener('click', () => runOrderAction('/submit'));
  elements.orderCancel.addEventListener('click', () => runOrderAction('/cancel'));
  elements.orderDelete.addEventListener('click', async () => {
    try {
      const orderId = getSelectedOrderId();
      if (!orderId) {
        logMessage('请选择订单。', false);
        return;
      }
      await mutate(`/orders/${encodeURIComponent(orderId)}`, 'DELETE');
      logMessage('Order deleted.');
      await refreshCurrentView();
    } catch (error) {
      logMessage(error.message, false);
    }
  });
  elements.orderItemAdd.addEventListener('click', () => upsertOrderItem('add'));
  elements.orderItemUpsert.addEventListener('click', () => upsertOrderItem('update'));
  elements.orderItemDelete.addEventListener('click', deleteOrderItem);

  elements.llmQueryForm.addEventListener('submit', handleLlmSubmit);
  elements.llmExampleSuppliers.addEventListener('click', () => {
    elements.llmPrompt.value = '列出上海的所有供应商';
    elements.llmPrompt.focus();
  });
  elements.llmExampleInventory.addEventListener('click', () => {
    elements.llmPrompt.value = '统计 SKU P001 的总库存数量';
    elements.llmPrompt.focus();
  });
}

async function boot() {
  renderResourceSelect();
  renderFilters();
  renderRecordEditor();
  renderOrderActions();
  renderLlmResult(null);
  wireForms();
  wireBrowserControls();
  elements.detailView.textContent = 'Select a row to inspect JSON.';

  try {
    await refreshCurrentView();
    logMessage('Frontend ready.');
  } catch (error) {
    logMessage(error.message, false);
    elements.detailView.textContent = 'Backend is unreachable. Start the Flask API first, then refresh.';
  }
}

boot();