const API = '/api';
const CAT_LABELS = { relationship: 'Human Relations', money: 'Money', work: 'Work', health: 'Health' };

class LifeNavigator {
    constructor() {
        this.token = localStorage.getItem('ln_token');
        this.user = JSON.parse(localStorage.getItem('ln_user') || 'null');
        this.reviewScore = 0;
        this.init();
    }

    init() {
        this.bindAuth();
        this.bindNav();
        this.bindDreams();
        this.bindMits();
        this.bindReview();
        if (this.token) this.showApp();
        else document.getElementById('authScreen').style.display = '';
    }

    headers() {
        const h = { 'Content-Type': 'application/json' };
        if (this.token) h['Authorization'] = `Bearer ${this.token}`;
        return h;
    }

    async api(path, opts = {}) {
        const res = await fetch(API + path, { headers: this.headers(), ...opts });
        if (res.status === 401) { this.logout(); return null; }
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error');
        return data;
    }

    // Auth
    bindAuth() {
        document.querySelectorAll('.auth-tab').forEach(tab => {
            tab.addEventListener('click', () => {
                document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                document.getElementById('authSubmitBtn').textContent = tab.dataset.mode === 'login' ? 'ログイン' : '新規登録';
            });
        });

        document.getElementById('authForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const mode = document.querySelector('.auth-tab.active').dataset.mode;
            const username = document.getElementById('authUser').value.trim();
            const password = document.getElementById('authPass').value;
            try {
                const data = await this.api(`/auth/${mode}`, {
                    method: 'POST',
                    body: JSON.stringify({ username, password })
                });
                this.token = data.token;
                this.user = data.user;
                localStorage.setItem('ln_token', data.token);
                localStorage.setItem('ln_user', JSON.stringify(data.user));
                this.showApp();
            } catch (err) {
                const el = document.getElementById('authError');
                el.textContent = err.message;
                el.style.display = '';
            }
        });

        document.getElementById('logoutBtn').addEventListener('click', () => this.logout());
    }

    logout() {
        this.token = null;
        this.user = null;
        localStorage.removeItem('ln_token');
        localStorage.removeItem('ln_user');
        document.getElementById('authScreen').style.display = '';
        document.getElementById('appScreen').style.display = 'none';
    }

    showApp() {
        document.getElementById('authScreen').style.display = 'none';
        document.getElementById('appScreen').style.display = '';
        document.getElementById('headerUser').textContent = this.user.username;
        this.loadDashboard();
    }

    // Navigation
    bindNav() {
        document.querySelectorAll('.nav-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
                document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
                btn.classList.add('active');
                document.getElementById(`page-${btn.dataset.page}`).classList.add('active');
                this.loadPage(btn.dataset.page);
            });
        });
    }

    loadPage(page) {
        if (page === 'dashboard') this.loadDashboard();
        else if (page === 'dreams') this.loadDreams();
        else if (page === 'mits') this.loadMits();
        else if (page === 'review') this.loadReview();
    }

    // Dashboard
    async loadDashboard() {
        const [stats, mits] = await Promise.all([
            this.api('/reviews/stats'),
            this.api('/mits')
        ]);
        if (!stats || !mits) return;

        const rate = stats.total_mits > 0 ? Math.round((stats.completed_mits / stats.total_mits) * 100) : 0;

        document.getElementById('dashStats').innerHTML = `
            <div class="stat-box"><div class="number">${stats.streak.current_streak}</div><div class="label">Day Streak</div></div>
            <div class="stat-box"><div class="number">${stats.avg_score || '-'}</div><div class="label">Avg Score (30d)</div></div>
            <div class="stat-box"><div class="number">${rate}%</div><div class="label">MIT Rate</div></div>
            <div class="stat-box"><div class="number">${stats.streak.longest_streak}</div><div class="label">Best Streak</div></div>
        `;

        if (mits.length === 0) {
            document.getElementById('dashMits').innerHTML = '<div class="empty"><div class="icon">*</div><p>No MITs today. Set your 3 tasks!</p></div>';
        } else {
            document.getElementById('dashMits').innerHTML = mits.map(m => this.renderMit(m)).join('');
            this.bindMitClicks('dashMits');
        }

        const cats = ['relationship', 'money', 'work', 'health'];
        const catHtml = cats.map(c => {
            const s = stats.category_stats.find(x => x.category === c) || { total: 0, done: 0 };
            const pct = s.total > 0 ? Math.round((s.done / s.total) * 100) : 0;
            return `<div class="cat-row">
                <span class="cat-name"><span class="category-dot cat-${c}"></span>${CAT_LABELS[c]}</span>
                <div class="cat-bar"><div class="progress-bar"><div class="progress-fill" style="width:${pct}%;background:var(--${c})"></div></div></div>
                <span class="cat-pct">${pct}%</span>
            </div>`;
        }).join('');
        document.getElementById('dashCategories').innerHTML = catHtml;
    }

    // Dreams
    bindDreams() {
        document.getElementById('addDreamBtn').addEventListener('click', async () => {
            const title = document.getElementById('dreamTitle').value.trim();
            const category = document.getElementById('dreamCategory').value;
            const description = document.getElementById('dreamDesc').value.trim();
            const target_date = document.getElementById('dreamDate').value;
            if (!title) return;
            try {
                await this.api('/dreams', { method: 'POST', body: JSON.stringify({ title, category, description, target_date }) });
                document.getElementById('dreamTitle').value = '';
                document.getElementById('dreamDesc').value = '';
                document.getElementById('dreamDate').value = '';
                this.loadDreams();
            } catch (err) { alert(err.message); }
        });
    }

    async loadDreams() {
        const dreams = await this.api('/dreams');
        if (!dreams) return;
        if (dreams.length === 0) {
            document.getElementById('dreamsList').innerHTML = '<div class="empty"><div class="icon">*</div><p>No dreams yet. Add up to 3!</p></div>';
            return;
        }
        document.getElementById('dreamsList').innerHTML = dreams.map(d => `
            <div class="card">
                <div class="card-header">
                    <h3><span class="category-dot cat-${d.category}"></span>${this.esc(d.title)}</h3>
                    <span class="badge badge-${d.category}">${CAT_LABELS[d.category]}</span>
                </div>
                ${d.description ? `<p style="font-size:0.85rem;color:var(--muted);margin-bottom:0.5rem">${this.esc(d.description)}</p>` : ''}
                <div style="display:flex;justify-content:space-between;align-items:center">
                    ${d.target_date ? `<span style="font-size:0.8rem;color:var(--muted)">Target: ${d.target_date}</span>` : '<span></span>'}
                    <button class="btn btn-danger btn-sm" onclick="app.deleteDream(${d.id})">Delete</button>
                </div>
            </div>
        `).join('');
    }

    async deleteDream(id) {
        await this.api(`/dreams/${id}`, { method: 'DELETE' });
        this.loadDreams();
    }

    // MITs
    bindMits() {
        document.getElementById('addMitBtn').addEventListener('click', async () => {
            const task = document.getElementById('mitTask').value.trim();
            const category = document.getElementById('mitCategory').value;
            if (!task) return;
            try {
                await this.api('/mits', { method: 'POST', body: JSON.stringify({ task, category }) });
                document.getElementById('mitTask').value = '';
                this.loadMits();
            } catch (err) { alert(err.message); }
        });

        document.getElementById('mitTask').addEventListener('keydown', (e) => {
            if (e.key === 'Enter') document.getElementById('addMitBtn').click();
        });
    }

    async loadMits() {
        const [mits, history] = await Promise.all([
            this.api('/mits'),
            this.api('/mits/history?days=7')
        ]);
        if (!mits) return;

        if (mits.length === 0) {
            document.getElementById('mitsList').innerHTML = '<div class="empty"><div class="icon">*</div><p>Add your 3 most important tasks</p></div>';
        } else {
            document.getElementById('mitsList').innerHTML = mits.map(m => this.renderMit(m)).join('');
            this.bindMitClicks('mitsList');
        }

        if (history && history.length > 0) {
            document.getElementById('mitsHistory').innerHTML = history.map(h => {
                const pct = h.total > 0 ? Math.round((h.done / h.total) * 100) : 0;
                return `<div class="review-mini">
                    <span class="review-date">${h.date}</span>
                    <span class="review-score">${h.done}/${h.total}</span>
                    <div style="flex:1"><div class="progress-bar"><div class="progress-fill" style="width:${pct}%;background:var(--primary)"></div></div></div>
                </div>`;
            }).join('');
        }
    }

    renderMit(m) {
        return `<div class="mit-item ${m.is_done ? 'done' : ''}" data-id="${m.id}">
            <div class="mit-check">${m.is_done ? '&#10003;' : ''}</div>
            <span class="mit-text"><span class="category-dot cat-${m.category}"></span>${this.esc(m.task)}</span>
            <span class="badge badge-${m.category}" style="font-size:0.65rem">${CAT_LABELS[m.category]}</span>
            <span class="mit-delete" data-del="${m.id}">&times;</span>
        </div>`;
    }

    bindMitClicks(containerId) {
        const container = document.getElementById(containerId);
        container.querySelectorAll('.mit-item').forEach(el => {
            el.addEventListener('click', async (e) => {
                if (e.target.classList.contains('mit-delete') || e.target.closest('.mit-delete')) {
                    const delId = e.target.closest('.mit-delete').dataset.del;
                    await this.api(`/mits/${delId}`, { method: 'DELETE' });
                } else {
                    await this.api(`/mits/${el.dataset.id}/toggle`, { method: 'PUT' });
                }
                this.loadMits();
                this.loadDashboard();
            });
        });
    }

    // Review
    bindReview() {
        document.querySelectorAll('.score-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.score-btn').forEach(b => b.classList.remove('selected'));
                btn.classList.add('selected');
                this.reviewScore = parseInt(btn.dataset.score);
            });
        });

        document.getElementById('saveReviewBtn').addEventListener('click', async () => {
            if (!this.reviewScore) { alert('Please select a score'); return; }
            try {
                await this.api('/reviews', {
                    method: 'POST',
                    body: JSON.stringify({
                        score: this.reviewScore,
                        good_thing: document.getElementById('reviewGood').value.trim(),
                        learned: document.getElementById('reviewLearned').value.trim(),
                        tomorrow_focus: document.getElementById('reviewTomorrow').value.trim()
                    })
                });
                const status = document.getElementById('reviewStatus');
                status.textContent = 'Saved!';
                status.style.display = '';
                setTimeout(() => status.style.display = 'none', 2000);
                this.loadReview();
            } catch (err) { alert(err.message); }
        });
    }

    async loadReview() {
        const [today, history] = await Promise.all([
            this.api('/reviews/today'),
            this.api('/reviews/history?days=14')
        ]);

        if (today) {
            this.reviewScore = today.score;
            document.querySelectorAll('.score-btn').forEach(b => {
                b.classList.toggle('selected', parseInt(b.dataset.score) === today.score);
            });
            document.getElementById('reviewGood').value = today.good_thing || '';
            document.getElementById('reviewLearned').value = today.learned || '';
            document.getElementById('reviewTomorrow').value = today.tomorrow_focus || '';
        }

        if (history && history.length > 0) {
            document.getElementById('reviewHistory').innerHTML = history.map(r => `
                <div class="review-mini">
                    <span class="review-date">${r.date}</span>
                    <span class="review-score" style="color:var(--primary-light)">${r.score}/5</span>
                    <span class="review-text">${this.esc(r.good_thing || '')}</span>
                </div>
            `).join('');
        }
    }

    esc(s) {
        const d = document.createElement('div');
        d.textContent = s;
        return d.innerHTML;
    }
}

let app;
document.addEventListener('DOMContentLoaded', () => { app = new LifeNavigator(); });
