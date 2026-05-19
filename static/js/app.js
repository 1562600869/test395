let goals = [];
let currentGoalId = null;
let editingGoalId = null;

const API_BASE = '/api';

function showToast(message, type = 'success') {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.style.display = 'block';
    toast.style.background = type === 'success' ? '#4CAF50' : '#ff6b6b';
    setTimeout(() => {
        toast.style.display = 'none';
    }, 3000);
}

async function fetchGoals() {
    const response = await fetch(`${API_BASE}/goals`);
    goals = await response.json();
    renderGoalList();
    updateStats();
}

async function fetchStats() {
    const response = await fetch(`${API_BASE}/stats`);
    return await response.json();
}

async function updateStats() {
    const stats = await fetchStats();
    document.getElementById('streakValue').textContent = stats.streak;
    document.getElementById('totalHours').textContent = stats.total_hours.toFixed(1);
    document.getElementById('totalRecords').textContent = stats.total_records;
    document.getElementById('activeGoals').textContent = goals.length;
    
    renderTrendChart(stats.daily_hours);
    renderCalendar(stats.daily_hours_map);
}

function renderGoalList() {
    const container = document.getElementById('goalList');
    
    if (goals.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <p>还没有学习目标</p>
                <p style="font-size: 0.9rem; margin-top: 5px;">点击"新建目标"开始你的学习之旅</p>
            </div>
        `;
        document.getElementById('goalDetailSection').style.display = 'none';
        return;
    }

    container.innerHTML = goals.map(goal => {
        const progress = calculateGoalProgress(goal);
        const warning = getGoalWarning(goal);
        return `
            <div class="goal-card ${goal.id === currentGoalId ? 'active' : ''}" onclick="selectGoal('${goal.id}')">
                ${warning ? `<div class="warning">⚠️ ${warning}</div>` : ''}
                <h3>${goal.name}</h3>
                <div class="meta">
                    ${goal.deadline ? `📅 截止: ${goal.deadline}` : ''}
                    ${goal.deadline ? ' · ' : ''}
                    🎯 ${goal.total_hours} 小时目标
                </div>
                <div class="progress-info">
                    <div class="progress-bar">
                        <div class="progress-fill" style="width: ${progress.percent}%"></div>
                    </div>
                    <span class="progress-text">${progress.percent}%</span>
                </div>
                <div style="margin-top: 8px; color: #666; font-size: 0.85rem;">
                    已学 ${progress.learned.toFixed(1)} / ${goal.total_hours} 小时
                    · ${goal.resources.length} 个资源
                </div>
            </div>
        `;
    }).join('');
}

function calculateGoalProgress(goal) {
    if (!goal._records || goal._records.length === 0 || !goal.resources || goal.resources.length === 0) {
        return { learned: 0, percent: 0, resourceProgress: {} };
    }
    
    const resourceProgress = {};
    goal._records.forEach(record => {
        if (record.resource_id) {
            if (!resourceProgress[record.resource_id]) {
                resourceProgress[record.resource_id] = 0;
            }
            resourceProgress[record.resource_id] += record.amount;
        }
    });
    
    let totalPercent = 0;
    let validResources = 0;
    let totalLearned = 0;
    
    goal.resources.forEach(resource => {
        const learned = resourceProgress[resource.id] || 0;
        totalLearned += learned;
        if (resource.total > 0) {
            const percent = Math.min(100, (learned / resource.total) * 100);
            totalPercent += percent;
            validResources++;
        }
    });
    
    const percent = validResources > 0 ? parseFloat((totalPercent / validResources).toFixed(1)) : 0;
    
    return { learned: totalLearned, percent, resourceProgress };
}

function getGoalWarning(goal) {
    if (!goal.deadline) return null;
    
    const today = new Date();
    const deadline = new Date(goal.deadline);
    const daysLeft = Math.ceil((deadline - today) / (1000 * 60 * 60 * 24));
    
    if (daysLeft < 0) return '已超过截止日期';
    
    const progress = calculateGoalProgress(goal);
    if (daysLeft <= 7 && progress.percent < 80) {
        return `截止日期临近！还剩 ${daysLeft} 天，仅完成 ${progress.percent}%`;
    }
    
    return null;
}

async function selectGoal(goalId) {
    currentGoalId = goalId;
    renderGoalList();
    
    const response = await fetch(`${API_BASE}/goals/${goalId}`);
    const data = await response.json();
    
    const goal = data.goal;
    goal._records = data.records;
    
    const goalIndex = goals.findIndex(g => g.id === goalId);
    if (goalIndex !== -1) {
        goals[goalIndex] = goal;
    }
    
    renderGoalDetail(goal);
    document.getElementById('goalDetailSection').style.display = 'grid';
}

function renderGoalDetail(goal) {
    document.getElementById('goalDetailTitle').innerHTML = `
        <span>${goal.name}</span>
        <div class="actions">
            <button class="btn btn-small btn-secondary" onclick="openShareModal()">🔗 分享</button>
            <button class="btn btn-small btn-secondary" onclick="openEditGoalModal()">✏️ 编辑</button>
            <button class="btn btn-small btn-danger" onclick="deleteGoal()">🗑️ 删除</button>
        </div>
    `;
    
    const progress = calculateGoalProgress(goal);
    const warning = getGoalWarning(goal);
    
    document.getElementById('goalWarnings').innerHTML = warning ? `<div class="warning">⚠️ ${warning}</div>` : '';
    
    const resourceProgress = progress.resourceProgress;

    document.getElementById('goalDetailContent').innerHTML = `
        ${goal.description ? `<p style="color: #666; margin-bottom: 20px;">${goal.description}</p>` : ''}
        
        <div style="margin-bottom: 20px;">
            <div style="display: flex; justify-content: space-between; margin-bottom: 10px;">
                <span style="color: #333; font-weight: 500;">整体进度（资源平均）</span>
                <span style="color: #667eea; font-weight: bold;">${progress.percent}%</span>
            </div>
            <div class="progress-bar">
                <div class="progress-fill" style="width: ${progress.percent}%"></div>
            </div>
            <div style="margin-top: 10px; color: #666; font-size: 0.9rem;">
                已学习 ${progress.learned.toFixed(1)} / ${goal.total_hours} 小时
                ${goal.deadline ? ` · 截止日期: ${goal.deadline}` : ''}
            </div>
        </div>
    `;

    const resourceSelect = document.getElementById('recordResource');
    resourceSelect.innerHTML = '<option value="">选择资源...</option>' + 
        goal.resources.map(r => `<option value="${r.id}" data-name="${r.name}">${r.name}</option>`).join('');

    renderResourceList(goal, resourceProgress);
    renderRecordsList(goal._records);
}

function renderResourceList(goal, resourceProgress) {
    const container = document.getElementById('resourceList');
    
    if (goal.resources.length === 0) {
        container.innerHTML = `
            <div class="empty-state" style="padding: 20px;">
                <p style="font-size: 0.9rem;">暂无学习资源</p>
            </div>
        `;
        return;
    }

    container.innerHTML = goal.resources.map(resource => {
        const learned = resourceProgress[resource.id] || 0;
        const percent = resource.total > 0 ? Math.min(100, (learned / resource.total) * 100).toFixed(1) : 0;
        
        const typeLabels = {
            video: '🎬 视频',
            book: '📖 书籍',
            course: '🎓 课程',
            article: '📄 文章',
            url: '🔗 网址'
        };
        
        return `
            <div class="resource-item">
                <div class="resource-info">
                    <h4>${resource.name}</h4>
                    <div>
                        <span class="type">${typeLabels[resource.type] || resource.type}</span>
                        <span class="total">已学 ${learned.toFixed(1)} / ${resource.total}</span>
                        ${resource.url ? `<a href="${resource.url}" target="_blank" style="margin-left: 10px; color: #667eea;">🔗 打开</a>` : ''}
                    </div>
                </div>
                <div style="display: flex; align-items: center; gap: 15px;">
                    <div style="min-width: 60px; text-align: right;">
                        <span style="font-weight: bold; color: #667eea;">${percent}%</span>
                    </div>
                    <button class="btn btn-small btn-danger" onclick="deleteResource('${resource.id}')">删除</button>
                </div>
            </div>
        `;
    }).join('');
}

function renderRecordsList(records) {
    const container = document.getElementById('recordsList');
    
    const sorted = [...records].sort((a, b) => new Date(b.date) - new Date(a.date));
    
    if (sorted.length === 0) {
        container.innerHTML = `
            <div class="empty-state" style="padding: 20px;">
                <p style="font-size: 0.9rem;">暂无学习记录</p>
            </div>
        `;
        return;
    }

    container.innerHTML = sorted.map(record => `
        <div class="record-item">
            <div class="record-header">
                <span style="font-weight: 500;">${record.resource_name || '未指定资源'}</span>
                <div style="display: flex; align-items: center; gap: 10px;">
                    <span class="record-amount">+${record.amount}</span>
                    <button class="btn btn-small btn-danger" onclick="deleteRecord('${record.id}')">×</button>
                </div>
            </div>
            <div class="record-date">${record.date}</div>
            ${record.notes ? `<div class="record-notes">${record.notes}</div>` : ''}
        </div>
    `).join('');
}

function openGoalModal() {
    editingGoalId = null;
    document.getElementById('goalModalTitle').textContent = '新建学习目标';
    document.getElementById('goalName').value = '';
    document.getElementById('goalDescription').value = '';
    document.getElementById('goalDeadline').value = '';
    document.getElementById('goalTotalHours').value = '';
    document.getElementById('goalModal').classList.add('active');
}

function openEditGoalModal() {
    const goal = goals.find(g => g.id === currentGoalId);
    if (!goal) return;
    
    editingGoalId = goal.id;
    document.getElementById('goalModalTitle').textContent = '编辑学习目标';
    document.getElementById('goalName').value = goal.name;
    document.getElementById('goalDescription').value = goal.description || '';
    document.getElementById('goalDeadline').value = goal.deadline || '';
    document.getElementById('goalTotalHours').value = goal.total_hours;
    document.getElementById('goalModal').classList.add('active');
}

function closeGoalModal() {
    document.getElementById('goalModal').classList.remove('active');
    editingGoalId = null;
}

async function saveGoal() {
    const name = document.getElementById('goalName').value.trim();
    const description = document.getElementById('goalDescription').value.trim();
    const deadline = document.getElementById('goalDeadline').value;
    const totalHours = parseFloat(document.getElementById('goalTotalHours').value);

    if (!name) {
        showToast('请输入目标名称', 'error');
        return;
    }
    if (isNaN(totalHours) || totalHours <= 0) {
        showToast('请输入有效的总学时', 'error');
        return;
    }

    const data = { name, description, deadline, total_hours: totalHours };

    try {
        let response;
        if (editingGoalId) {
            response = await fetch(`${API_BASE}/goals/${editingGoalId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
            showToast('目标已更新');
        } else {
            response = await fetch(`${API_BASE}/goals`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
            showToast('目标已创建');
        }

        if (response.ok) {
            closeGoalModal();
            await fetchGoals();
            if (editingGoalId) {
                await selectGoal(editingGoalId);
            }
        }
    } catch (error) {
        showToast('保存失败', 'error');
    }
}

async function deleteGoal() {
    if (!confirm('确定要删除这个目标吗？所有相关资源和记录都将被删除。')) return;

    try {
        const response = await fetch(`${API_BASE}/goals/${currentGoalId}`, {
            method: 'DELETE'
        });
        if (response.ok) {
            currentGoalId = null;
            showToast('目标已删除');
            await fetchGoals();
        }
    } catch (error) {
        showToast('删除失败', 'error');
    }
}

function openResourceModal() {
    document.getElementById('resourceName').value = '';
    document.getElementById('resourceType').value = 'video';
    document.getElementById('resourceTotal').value = '';
    document.getElementById('resourceUrl').value = '';
    document.getElementById('resourceModal').classList.add('active');
}

function closeResourceModal() {
    document.getElementById('resourceModal').classList.remove('active');
}

async function saveResource() {
    const name = document.getElementById('resourceName').value.trim();
    const type = document.getElementById('resourceType').value;
    const total = parseFloat(document.getElementById('resourceTotal').value);
    const url = document.getElementById('resourceUrl').value.trim();

    if (!name) {
        showToast('请输入资源名称', 'error');
        return;
    }
    if (isNaN(total) || total <= 0) {
        showToast('请输入有效的总量', 'error');
        return;
    }

    try {
        const response = await fetch(`${API_BASE}/goals/${currentGoalId}/resources`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, type, total, url })
        });

        if (response.ok) {
            closeResourceModal();
            showToast('资源已添加');
            await selectGoal(currentGoalId);
        }
    } catch (error) {
        showToast('添加失败', 'error');
    }
}

async function deleteResource(resourceId) {
    if (!confirm('确定要删除这个资源吗？相关学习记录也将被删除。')) return;

    try {
        const response = await fetch(`${API_BASE}/goals/${currentGoalId}/resources/${resourceId}`, {
            method: 'DELETE'
        });
        if (response.ok) {
            showToast('资源已删除');
            await selectGoal(currentGoalId);
        }
    } catch (error) {
        showToast('删除失败', 'error');
    }
}

async function addRecord() {
    const resourceSelect = document.getElementById('recordResource');
    const resourceId = resourceSelect.value;
    const resourceName = resourceSelect.options[resourceSelect.selectedIndex]?.dataset.name || '';
    const amount = parseFloat(document.getElementById('recordAmount').value);
    const date = document.getElementById('recordDate').value || new Date().toISOString().split('T')[0];
    const notes = document.getElementById('recordNotes').value.trim();

    if (!resourceId) {
        showToast('请选择学习资源', 'error');
        return;
    }
    if (isNaN(amount) || amount <= 0) {
        showToast('请输入有效的学习量', 'error');
        return;
    }

    try {
        const response = await fetch(`${API_BASE}/records`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                goal_id: currentGoalId,
                resource_id: resourceId,
                resource_name: resourceName,
                amount,
                date,
                notes
            })
        });

        if (response.ok) {
            document.getElementById('recordAmount').value = '';
            document.getElementById('recordNotes').value = '';
            showToast('记录已保存');
            await selectGoal(currentGoalId);
            await updateStats();
        }
    } catch (error) {
        showToast('保存失败', 'error');
    }
}

async function deleteRecord(recordId) {
    if (!confirm('确定要删除这条记录吗？')) return;

    try {
        const response = await fetch(`${API_BASE}/records/${recordId}`, {
            method: 'DELETE'
        });
        if (response.ok) {
            showToast('记录已删除');
            await selectGoal(currentGoalId);
            await updateStats();
        }
    } catch (error) {
        showToast('删除失败', 'error');
    }
}

function openShareModal() {
    document.getElementById('shareModal').classList.add('active');
    generateShareLink();
}

function closeShareModal() {
    document.getElementById('shareModal').classList.remove('active');
}

async function generateShareLink() {
    const container = document.getElementById('shareLinkContainer');
    
    try {
        const response = await fetch(`${API_BASE}/share/${currentGoalId}`, {
            method: 'POST'
        });
        const data = await response.json();
        const shareUrl = `${window.location.origin}/share/${data.token}`;
        
        container.innerHTML = `
            <div class="share-link">
                <input type="text" value="${shareUrl}" readonly id="shareUrlInput">
                <button class="btn btn-small" onclick="copyShareUrl()">复制</button>
            </div>
        `;
    } catch (error) {
        container.innerHTML = '<p style="color: #ff6b6b;">生成分享链接失败</p>';
    }
}

function copyShareUrl() {
    const input = document.getElementById('shareUrlInput');
    input.select();
    document.execCommand('copy');
    showToast('链接已复制');
}

function renderTrendChart(dailyHours) {
    const canvas = document.getElementById('trendChart');
    const ctx = canvas.getContext('2d');
    
    const container = canvas.parentElement;
    canvas.width = container.clientWidth;
    canvas.height = container.clientHeight;
    
    const padding = { top: 20, right: 20, bottom: 40, left: 50 };
    const chartWidth = canvas.width - padding.left - padding.right;
    const chartHeight = canvas.height - padding.top - padding.bottom;
    
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    const maxHours = Math.max(...dailyHours.map(d => d.hours), 1);
    
    ctx.strokeStyle = '#e0e0e0';
    ctx.lineWidth = 1;
    
    for (let i = 0; i <= 5; i++) {
        const y = padding.top + (chartHeight / 5) * i;
        ctx.beginPath();
        ctx.moveTo(padding.left, y);
        ctx.lineTo(canvas.width - padding.right, y);
        ctx.stroke();
        
        ctx.fillStyle = '#999';
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'right';
        const value = (maxHours * (5 - i) / 5).toFixed(1);
        ctx.fillText(value, padding.left - 10, y + 4);
    }
    
    const gradient = ctx.createLinearGradient(0, padding.top, 0, canvas.height - padding.bottom);
    gradient.addColorStop(0, 'rgba(102, 126, 234, 0.5)');
    gradient.addColorStop(1, 'rgba(102, 126, 234, 0)');
    
    ctx.beginPath();
    ctx.moveTo(padding.left, canvas.height - padding.bottom);
    
    dailyHours.forEach((day, index) => {
        const x = padding.left + (chartWidth / (dailyHours.length - 1)) * index;
        const y = padding.top + chartHeight - (day.hours / maxHours) * chartHeight;
        
        if (index === 0) {
            ctx.lineTo(x, y);
        } else {
            const prevX = padding.left + (chartWidth / (dailyHours.length - 1)) * (index - 1);
            const prevY = padding.top + chartHeight - (dailyHours[index - 1].hours / maxHours) * chartHeight;
            const cpX = (prevX + x) / 2;
            ctx.bezierCurveTo(cpX, prevY, cpX, y, x, y);
        }
    });
    
    ctx.lineTo(canvas.width - padding.right, canvas.height - padding.bottom);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();
    
    ctx.beginPath();
    dailyHours.forEach((day, index) => {
        const x = padding.left + (chartWidth / (dailyHours.length - 1)) * index;
        const y = padding.top + chartHeight - (day.hours / maxHours) * chartHeight;
        
        if (index === 0) {
            ctx.moveTo(x, y);
        } else {
            const prevX = padding.left + (chartWidth / (dailyHours.length - 1)) * (index - 1);
            const prevY = padding.top + chartHeight - (dailyHours[index - 1].hours / maxHours) * chartHeight;
            const cpX = (prevX + x) / 2;
            ctx.bezierCurveTo(cpX, prevY, cpX, y, x, y);
        }
    });
    ctx.strokeStyle = '#667eea';
    ctx.lineWidth = 2;
    ctx.stroke();
    
    dailyHours.forEach((day, index) => {
        if (index % 5 === 0 || index === dailyHours.length - 1) {
            const x = padding.left + (chartWidth / (dailyHours.length - 1)) * index;
            ctx.fillStyle = '#999';
            ctx.font = '10px sans-serif';
            ctx.textAlign = 'center';
            const date = new Date(day.date);
            ctx.fillText(`${date.getMonth() + 1}/${date.getDate()}`, x, canvas.height - padding.bottom + 20);
        }
    });
    
    ctx.fillStyle = '#666';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('日期', canvas.width / 2, canvas.height - 5);
    
    ctx.save();
    ctx.translate(15, canvas.height / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('学习时长 (小时)', 0, 0);
    ctx.restore();
}

function renderCalendar(dailyHours) {
    const container = document.getElementById('calendarContainer');
    
    const today = new Date();
    const oneYearAgo = new Date(today);
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
    
    const startDate = new Date(oneYearAgo);
    startDate.setDate(startDate.getDate() - startDate.getDay());
    
    const weeks = [];
    let currentDate = new Date(startDate);
    
    while (currentDate <= today || weeks.length < 53) {
        const week = [];
        for (let i = 0; i < 7; i++) {
            const dateStr = currentDate.toISOString().split('T')[0];
            week.push({
                date: dateStr,
                hours: dailyHours[dateStr] || 0,
                isPast: currentDate <= today,
                isCurrentMonth: currentDate.getMonth() === today.getMonth() && currentDate.getFullYear() === today.getFullYear()
            });
            currentDate.setDate(currentDate.getDate() + 1);
        }
        weeks.push(week);
    }
    
    const maxHours = Math.max(...Object.values(dailyHours), 1);
    
    function getColor(hours) {
        if (hours === 0) return '#ebedf0';
        const intensity = Math.min(hours / maxHours, 1);
        if (intensity < 0.25) return '#9be9a8';
        if (intensity < 0.5) return '#40c463';
        if (intensity < 0.75) return '#30a14e';
        return '#216e39';
    }
    
    const monthNames = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
    const dayNames = ['日', '一', '二', '三', '四', '五', '六'];
    
    let html = '<div class="calendar-month-labels">';
    html += '<div></div>';
    
    let lastMonth = -1;
    weeks.forEach((week, weekIndex) => {
        const firstDay = week[0];
        const month = new Date(firstDay.date).getMonth();
        if (month !== lastMonth && weekIndex > 0) {
            html += `<div class="month-label" style="grid-column: span 1;">${monthNames[month]}</div>`;
            lastMonth = month;
        } else if (weekIndex === 0) {
            lastMonth = month;
            html += `<div class="month-label" style="grid-column: span 1;">${monthNames[month]}</div>`;
        } else {
            html += '<div></div>';
        }
    });
    html += '</div>';
    
    html += '<div class="calendar-grid">';
    
    for (let day = 0; day < 7; day++) {
        html += `<div class="day-label">${dayNames[day]}</div>`;
    }
    
    for (let day = 0; day < 7; day++) {
        weeks.forEach((week, weekIndex) => {
            const dayData = week[day];
            if (!dayData) {
                html += '<div class="day-cell empty"></div>';
                return;
            }
            
            const date = new Date(dayData.date);
            const isToday = date.toDateString() === today.toDateString();
            
            html += `
                <div class="day-cell" 
                     style="background: ${dayData.isPast ? getColor(dayData.hours) : 'transparent'}; ${isToday ? 'box-shadow: 0 0 0 2px #667eea;' : ''}"
                     title="${dayData.date}: ${dayData.hours.toFixed(1)} 小时">
                </div>
            `;
        });
    }
    
    html += '</div>';
    container.innerHTML = html;
}

function init() {
    document.getElementById('recordDate').value = new Date().toISOString().split('T')[0];
    
    document.getElementById('goalModal').addEventListener('click', (e) => {
        if (e.target.id === 'goalModal') closeGoalModal();
    });
    document.getElementById('resourceModal').addEventListener('click', (e) => {
        if (e.target.id === 'resourceModal') closeResourceModal();
    });
    document.getElementById('shareModal').addEventListener('click', (e) => {
        if (e.target.id === 'shareModal') closeShareModal();
    });
    
    window.addEventListener('resize', () => {
        fetchStats();
    });
    
    fetchGoals();
}

init();
