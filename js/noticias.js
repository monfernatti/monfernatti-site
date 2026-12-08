/* Notícias do mercado imobiliário (#noticias, /noticias e #noticia/<slug>).
   Os artigos ficam na tabela "noticias" do Supabase. Toda semana o Claude publica um novo
   (supabase/migracao-005-noticias.sql explica como). O gestor pode ocultar ou apagar pelo próprio artigo. */

const NT_TITULO = "Notícias do mercado imobiliário | Monfernatti Imóveis";
const NT_DESC = "Toda semana, o que muda para quem compra, vende ou aluga imóveis: financiamento, juros, leis, preços e o mercado de Cornélio Procópio e região.";
const NT = { lista: null, erro: false, carregando: null, filtro: "" };

function carregarNoticias(forcar){
  if(NT.carregando && !forcar) return NT.carregando;
  if(!window.MF || !MF.configurado){ NT.lista = []; return Promise.resolve([]); }
  NT.carregando = MF.noticias()
    .then(l=>{ NT.lista = l; NT.erro = false; return l; })
    .catch(()=>{ NT.lista = NT.lista || []; NT.erro = true; return NT.lista; })
    .then(l=>{
      const r = rota().nome;
      if(r==="noticias"||r==="noticia") render();
      else { const el = document.getElementById("nt-inicio"); if(el) el.outerHTML = secaoNoticiasInicio(); }
      return l;
    });
  return NT.carregando;
}
const ntPublicadas = () => (NT.lista||[]).filter(n=>n.publicado!==false);

/* "2026-12-08" -> "8 de dezembro de 2026" (sem mudar o dia por causa do fuso) */
function ntData(iso){
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso||""); if(!m) return "";
  return new Date(+m[1], +m[2]-1, +m[3]).toLocaleDateString("pt-BR",{day:"numeric", month:"long", year:"numeric"});
}
/* Fotos do Unsplash: pede o tamanho certo para não pesar no celular */
function ntImg(url, largura){
  if(!url || !/^https:\/\//.test(url)) return "";
  if(/^https:\/\/images\.unsplash\.com\//.test(url) && !/[?&]w=/.test(url))
    return url + (url.includes("?")?"&":"?") + "auto=format&fit=crop&q=70&w=" + largura;
  return url;
}
/* O corpo do artigo vem em HTML simples. Só passam títulos, parágrafos, listas, ênfase e links https. */
function ntLimpar(html){
  const OK = new Set(["P","H2","H3","UL","OL","LI","STRONG","B","EM","I","A","BLOCKQUOTE","BR"]);
  const tpl = document.createElement("template"); tpl.innerHTML = String(html||"");
  const limpar = no => {
    [...no.childNodes].forEach(f=>{
      if(f.nodeType===3) return;
      if(f.nodeType!==1 || !OK.has(f.tagName)){
        if(f.nodeType===1 && !/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|SVG|MATH|TEMPLATE)$/.test(f.tagName)){ limpar(f); f.replaceWith(...f.childNodes); }
        else f.remove();
        return;
      }
      const href = f.tagName==="A" ? f.getAttribute("href") : null;
      [...f.attributes].forEach(a=>f.removeAttribute(a.name));
      if(f.tagName==="A"){
        if(href && /^https:\/\//i.test(href)){ f.setAttribute("href", href); f.setAttribute("target","_blank"); f.setAttribute("rel","noopener nofollow"); }
        else { f.replaceWith(...f.childNodes); return; }
      }
      limpar(f);
    });
  };
  limpar(tpl.content);
  return tpl.innerHTML;
}

function cardNoticia(n, grande){
  const img = ntImg(n.imagem, grande?1000:640);
  return `<a class="nt-card${grande?" nt-grande":""}" href="#noticia/${encodeURIComponent(n._id)}">
    <div class="nt-foto">${img?`<img src="${esc(img)}" alt="" loading="lazy" decoding="async">`:`<span class="nt-sem-foto">${esc(n.categoria||"Notícias")}</span>`}${n.publicado===false?`<span class="nt-oculta">Oculta</span>`:""}</div>
    <div class="nt-info">
      <span class="nt-meta"><b>${esc(n.categoria||"Mercado")}</b> · <span class="tab">${esc(ntData(n.data))}</span></span>
      <h3>${esc(n.titulo||"")}</h3>
      <p>${esc(n.resumo||"")}</p>
    </div>
  </a>`;
}

/* Bloco "Notícias da semana" na página inicial (só aparece quando já existe notícia publicada) */
function secaoNoticiasInicio(){
  if(NT.lista===null) carregarNoticias();
  const l = ntPublicadas().slice(0,3);
  if(!l.length) return `<div id="nt-inicio"></div>`;
  return `<section class="wrap sec" id="nt-inicio">
    <div class="sec-h"><div><h2>Notícias do mercado</h2><p>Toda semana, o que muda para quem compra, vende ou aluga.</p></div><a class="btn btn-linha" href="#noticias">Ver todas</a></div>
    <div class="nt-grade">${l.map(n=>cardNoticia(n)).join("")}</div>
  </section>`;
}

function renderNoticias(app){
  metaPagina(NT_TITULO, NT_DESC);
  if(NT.lista===null){ carregarNoticias(); app.innerHTML = `<div class="wrap carregando">Carregando notícias…</div>`; return; }
  const todas = S.podeCrm ? (NT.lista||[]) : ntPublicadas();
  const cats = [...new Set(todas.map(n=>n.categoria).filter(Boolean))].sort();
  const l = NT.filtro ? todas.filter(n=>n.categoria===NT.filtro) : todas;
  app.innerHTML = `
  <section class="wrap sec nt-pagina">
    <div class="sec-h"><div><span class="eyebrow">Atualizado toda semana</span><h2>Notícias do mercado imobiliário</h2><p>Financiamento, juros, leis e preços: o que muda para quem compra, vende ou aluga em Cornélio Procópio e no Brasil, explicado em poucos minutos.</p></div></div>
    ${cats.length>1?`<div class="chips nt-filtro" role="group" aria-label="Filtrar por assunto"><button type="button" class="chip${NT.filtro?"":" on"}" data-nt-cat="">Todas</button>${cats.map(c=>`<button type="button" class="chip${NT.filtro===c?" on":""}" data-nt-cat="${esc(c)}">${esc(c)}</button>`).join("")}</div>`:""}
    ${NT.erro && !todas.length ? `<div class="aviso"><b>Não foi possível carregar as notícias agora.</b><br>Tente atualizar a página em instantes.</div>`
      : !l.length ? `<div class="aviso">As primeiras notícias chegam nesta semana. Enquanto isso, fale comigo pelo WhatsApp <b class="tab">(43) 99977-9003</b> se tiver alguma dúvida sobre o mercado.</div>`
      : `<div class="nt-grade">${l.map((n,k)=>cardNoticia(n, k===0 && !NT.filtro)).join("")}</div>`}
    <p class="nt-nota">Os textos são resumos originais feitos a partir de fontes públicas, sempre com o link para a notícia completa. Não substituem orientação jurídica ou financeira para o seu caso: na dúvida, me chame.</p>
  </section>`;
  app.querySelectorAll("[data-nt-cat]").forEach(b=>b.onclick=()=>{ NT.filtro = b.dataset.ntCat; renderNoticias(app); });
}

function renderNoticia(app, id){
  if(NT.lista===null){ carregarNoticias(); app.innerHTML = `<div class="wrap carregando">Carregando notícia…</div>`; return; }
  const n = (NT.lista||[]).find(x=>x._id===id);
  if(!n || (n.publicado===false && !S.podeCrm)){
    metaPagina(NT_TITULO, NT_DESC);
    app.innerHTML = `<section class="wrap sec"><div class="aviso"><b>Notícia não encontrada.</b><br>Ela pode ter sido removida. <a href="#noticias">Ver todas as notícias</a></div></section>`;
    return;
  }
  metaPagina((n.titulo||"Notícia") + " | Monfernatti Imóveis", n.resumo || NT_DESC);
  const img = ntImg(n.imagem, 1400);
  const fontes = (Array.isArray(n.fontes)?n.fontes:[]).filter(f=>f && /^https:\/\//.test(f.url||""));
  const link = location.origin + "/#noticia/" + encodeURIComponent(n._id);
  const outras = ntPublicadas().filter(x=>x._id!==n._id).slice(0,3);
  app.innerHTML = `
  <article class="wrap sec nt-artigo">
    <a class="nt-voltar" href="#noticias">← Todas as notícias</a>
    <span class="nt-meta"><b>${esc(n.categoria||"Mercado")}</b> · <span class="tab">${esc(ntData(n.data))}</span></span>
    <h1>${esc(n.titulo||"")}</h1>
    ${n.resumo?`<p class="nt-linha-fina">${esc(n.resumo)}</p>`:""}
    ${img?`<figure class="nt-capa"><img src="${esc(img)}" alt="" decoding="async">${n.imagemCredito?`<figcaption>${esc(n.imagemCredito)}</figcaption>`:""}</figure>`:""}
    <div class="nt-corpo">${ntLimpar(n.corpo)}</div>
    ${fontes.length?`<div class="nt-fontes"><b>Fontes</b><ul>${fontes.map(f=>`<li><a href="${esc(f.url)}" target="_blank" rel="noopener nofollow">${esc(f.nome||f.url)}</a></li>`).join("")}</ul></div>`:""}
    <div class="cta-faixa"><div><span class="eyebrow">Ficou com dúvida?</span><h3>Veja como isso afeta o seu imóvel</h3><p>Me conte o seu caso no WhatsApp: compra, venda, aluguel ou financiamento. Respondo pessoalmente.</p></div><a class="btn btn-whats" target="_blank" rel="noopener" href="${waLink("Olá Fernando, li a notícia \""+(n.titulo||"")+"\" no site e queria tirar uma dúvida.")}">${ICO.whats} Falar no WhatsApp</a></div>
    <div class="nt-acoes"><a class="btn btn-linha" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent((n.titulo||"")+" "+link)}">${ICO.whats} Compartilhar</a></div>
    ${S.podeCrm?`<div class="aviso nt-gestor"><b>Só a equipe vê este quadro.</b> ${n.publicado===false?"Esta notícia está oculta.":"Publicada automaticamente pelo Claude."}
      <div class="chips" style="margin-top:10px"><button type="button" class="btn btn-linha" data-nt-pub>${n.publicado===false?"Mostrar no site":"Ocultar do site"}</button><button type="button" class="btn btn-linha" data-nt-apagar>Apagar</button></div></div>`:""}
  </article>
  ${outras.length?`<section class="wrap sec" style="padding-top:0"><div class="sec-h"><div><h2>Outras notícias</h2></div></div><div class="nt-grade">${outras.map(x=>cardNoticia(x)).join("")}</div></section>`:""}`;
  const pub = app.querySelector("[data-nt-pub]");
  if(pub) pub.onclick = async()=>{
    pub.disabled = true;
    try{ await MF.alterarNoticia(n._id, {publicado: n.publicado===false}); await carregarNoticias(true); }
    catch(e){ pub.disabled = false; alert("Não foi possível alterar. Só o gestor pode ocultar notícias.\n"+(e.message||e)); }
  };
  const ap = app.querySelector("[data-nt-apagar]");
  if(ap) ap.onclick = async()=>{
    if(!confirm("Apagar esta notícia do site? Não dá para desfazer.")) return;
    ap.disabled = true;
    try{ await MF.apagarNoticia(n._id); location.hash = "#noticias"; await carregarNoticias(true); }
    catch(e){ ap.disabled = false; alert("Não foi possível apagar. Só o gestor pode apagar notícias.\n"+(e.message||e)); }
  };
}
