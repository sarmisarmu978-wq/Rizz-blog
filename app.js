(() => {
  const cfg = window.RIZZ_CONFIG || {};
  const configured = cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY &&
    !cfg.SUPABASE_URL.includes("YOUR_PROJECT") && !cfg.SUPABASE_ANON_KEY.includes("YOUR_");
  const $ = (id) => document.getElementById(id);
  const modal = $("adminModal");
  let supabaseClient, currentUser, ownerId = null, isOwner = false, posts = [];

  const toast = (message) => {
    const el = $("toast"); el.textContent = message; el.classList.add("show");
    setTimeout(() => el.classList.remove("show"), 2800);
  };
  const safeText = (value) => String(value ?? "");
  const escapeHtml = (value) => safeText(value).replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[c]));
  const validHttpUrl = (value) => {
    try { const u = new URL(value); return u.protocol === "https:" || u.protocol === "http:"; }
    catch { return false; }
  };
  const formatDate = (value) => new Intl.DateTimeFormat("id-ID", {
    day:"numeric", month:"long", year:"numeric"
  }).format(new Date(value));

  async function init() {
    if (!configured || !window.supabase) {
      $("feed").innerHTML = `<div class="empty-state glass"><h3>Supabase belum dikonfigurasi.</h3><p>Isi URL dan anon key di config.js, lalu refresh website.</p></div>`;
      $("loadingPanel").textContent = "Konfigurasi Supabase belum lengkap.";
      return;
    }
    supabaseClient = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    try {
      let { data: sessionData } = await supabaseClient.auth.getSession();
      if (!sessionData.session) {
        const { data, error } = await supabaseClient.auth.signInAnonymously();
        if (error) throw error;
        currentUser = data.user;
      } else currentUser = sessionData.session.user;

      // RPC ini mengklaim owner hanya jika slot kepemilikan masih kosong.
      const { data: claimedOwner, error: claimError } =
        await supabaseClient.rpc("claim_rizz_owner");
      if (claimError) throw claimError;
      ownerId = claimedOwner;
      isOwner = !!ownerId && currentUser.id === ownerId;
      $("roleBadge").textContent = isOwner ? "OWNER" : "VISITOR";
      $("roleBadge").classList.toggle("owner", isOwner);
      await loadPosts();
      $("loadingPanel").textContent = "";
    } catch (error) {
      console.error(error);
      $("feed").innerHTML = `<div class="empty-state glass"><h3>Gagal terhubung.</h3><p>${escapeHtml(error.message || "Periksa konfigurasi Supabase.")}</p></div>`;
      $("loadingPanel").textContent = "Gagal memeriksa akses. Periksa konfigurasi dan SQL Supabase.";
    }
  }

  async function loadPosts() {
    const { data, error } = await supabaseClient.from("rizz_posts")
      .select("id,title,body,image_url,link_label,link_url,created_at")
      .order("created_at", { ascending:false });
    if (error) throw error;
    posts = data || [];
    $("postCount").textContent = `${posts.length} POSTS`;
    renderFeed();
    if (isOwner) renderManage();
  }

  function renderFeed() {
    if (!posts.length) {
      $("feed").innerHTML = `<div class="empty-state glass"><div class="empty-icon">✳</div><h3>Belum ada cerita.</h3><p>Postingan baru akan muncul di sini.</p></div>`;
      return;
    }
    $("feed").innerHTML = posts.map((post) => `
      <article class="post-card glass">
        ${post.image_url ? `<img class="post-image" src="${escapeHtml(post.image_url)}" alt="${escapeHtml(post.title || "Foto postingan")}" loading="lazy">` : ""}
        <div class="post-content">
          <div class="post-date">${escapeHtml(formatDate(post.created_at))}</div>
          ${post.title ? `<h3 class="post-title">${escapeHtml(post.title)}</h3>` : ""}
          ${post.body ? `<p class="post-text">${escapeHtml(post.body)}</p>` : ""}
          ${post.link_url && validHttpUrl(post.link_url) ? `<a class="post-link" href="${escapeHtml(post.link_url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(post.link_label || "Buka link")} <span>↗</span></a>` : ""}
        </div>
      </article>`).join("");
  }

  function renderManage() {
    $("manageList").innerHTML = posts.length ? posts.map(p => `
      <div class="manage-item"><strong>${escapeHtml(p.title || p.body?.slice(0,48) || "Postingan tanpa judul")}</strong>
      <button class="delete-button" data-delete="${escapeHtml(p.id)}">Hapus</button></div>`).join("") :
      `<p class="panel-description">Belum ada postingan.</p>`;
    $("manageList").querySelectorAll("[data-delete]").forEach(button => {
      button.addEventListener("click", () => deletePost(button.dataset.delete));
    });
  }

  async function deletePost(id) {
    if (!isOwner || !confirm("Hapus postingan ini?")) return;
    const post = posts.find(p => p.id === id);
    const { error } = await supabaseClient.from("rizz_posts").delete().eq("id", id);
    if (error) return toast(error.message);
    if (post?.image_url) {
      const marker = "/storage/v1/object/public/rizz-images/";
      const index = post.image_url.indexOf(marker);
      if (index >= 0) {
        const path = decodeURIComponent(post.image_url.slice(index + marker.length));
        await supabaseClient.storage.from("rizz-images").remove([path]);
      }
    }
    await loadPosts(); toast("Postingan dihapus.");
  }

  $("postForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!isOwner) return;
    const title = $("postTitle").value.trim();
    const body = $("postText").value.trim();
    const file = $("postImage").files[0];
    const linkLabel = $("linkLabel").value.trim();
    const linkUrl = $("linkUrl").value.trim();
    const errorBox = $("formError"); errorBox.textContent = "";
    if (!title && !body && !file && !linkUrl) {
      errorBox.textContent = "Isi minimal salah satu: judul, teks, foto, atau link."; return;
    }
    if (linkUrl && !validHttpUrl(linkUrl)) {
      errorBox.textContent = "URL harus diawali http:// atau https://."; return;
    }
    if (file && !["image/jpeg","image/png","image/webp","image/gif"].includes(file.type)) {
      errorBox.textContent = "Format foto harus JPG, PNG, WEBP, atau GIF."; return;
    }
    if (file && file.size > 8 * 1024 * 1024) {
      errorBox.textContent = "Ukuran foto maksimal 8 MB."; return;
    }
    const button = $("publishButton"); button.disabled = true; button.textContent = "Publishing...";
    try {
      let imageUrl = null;
      if (file) {
        const ext = file.name.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g,"") || "jpg";
        const path = `${currentUser.id}/${crypto.randomUUID()}.${ext}`;
        const { error: uploadError } = await supabaseClient.storage.from("rizz-images")
          .upload(path, file, { cacheControl:"3600", upsert:false, contentType:file.type });
        if (uploadError) throw uploadError;
        const { data } = supabaseClient.storage.from("rizz-images").getPublicUrl(path);
        imageUrl = data.publicUrl;
      }
      const { error } = await supabaseClient.from("rizz_posts").insert({
        title: title || null, body: body || null, image_url: imageUrl,
        link_label: linkLabel || null, link_url: linkUrl || null, author_id: currentUser.id
      });
      if (error) throw error;
      $("postForm").reset(); await loadPosts(); toast("Postingan berhasil dipublikasikan.");
    } catch (error) {
      console.error(error); errorBox.textContent = error.message || "Gagal mempublikasikan.";
    } finally {
      button.disabled = false; button.innerHTML = 'Publish post <span>↗</span>';
    }
  });

  $("adminButton").addEventListener("click", () => {
    modal.classList.remove("hidden");
    $("loadingPanel").classList.add("hidden");
    if (isOwner) {
      $("panelTitle").textContent = "Owner dashboard";
      $("editor").classList.remove("hidden");
      $("visitorNotice").classList.add("hidden");
      $("claimNotice").classList.remove("hidden");
      $("claimNotice").textContent = "Kamu adalah owner website ini. Simpan akses akun/browser ini baik-baik.";
    } else {
      $("panelTitle").textContent = "Admin access";
      $("editor").classList.add("hidden");
      $("visitorNotice").classList.remove("hidden");
      $("claimNotice").classList.add("hidden");
    }
  });
  modal.addEventListener("click", (e) => {
    if (e.target.dataset.close === "true") modal.classList.add("hidden");
  });

  init();
})();