export function mountManifesto(section) {
  section.innerHTML = `
    <article class="lm">
      <header class="lm-header">
        <h2>Manifesto do Líder</h2>
        <p>Na Impresilk, quem recebe uma tarefa precisa saber o que entregar, até quando e com quem pode contar. Como líder, assumo estes compromissos.</p>
      </header>
      <div class="lm-columns">
        <section class="lm-rules">
          <h3>Combinados de liderança</h3>
          <dl>
            <dt>Combino o prazo com quem vai executar</dt>
            <dd>Antes de prometer uma data ao cliente, confiro a medida, o material e a disponibilidade da equipe. Registro na ordem de serviço a entrega, o responsável e o prazo.</dd>
            <dt>Aviso assim que o prazo corre risco</dt>
            <dd>Procuro quem depende da entrega, explico o impacto e combino a hora do próximo retorno. Se a data mudar, atualizo a ordem de serviço e aviso o comercial para alinhar com o cliente.</dd>
            <dt>Delego com autonomia</dt>
            <dd>Mostro como vamos conferir se a entrega ficou boa. Combinamos o que a pessoa pode decidir sozinha, quando pedir ajuda e quando vamos rever o andamento.</dd>
            <dt>Escuto antes de corrigir</dt>
            <dd>Quando alguém traz um problema, agradeço o aviso e ouço o que aconteceu. Dou feedback em particular, descrevo o fato e combinamos um ajuste. Reconheço quem ajuda a equipe a acertar.</dd>
            <dt>Confiro a entrega e fecho o combinado</dt>
            <dd>Verifico o resultado com a equipe, registro o que foi concluído e aviso quem assume a próxima etapa. Se houve retrabalho, combinamos o que mudar no próximo pedido.</dd>
          </dl>
        </section>
        <aside class="lm-aside">
          <section class="lm-example">
            <h3>Quando a medida da fachada muda</h3>
            <blockquote>“A largura medida na obra está diferente da ordem de serviço. Vou segurar o corte e conferir com a instalação. Às 14h, volto com a medida certa e digo se muda a data de entrega.”</blockquote>
          </section>
          <section class="lm-benefits">
            <h3>O que cada um ganha</h3>
            <dl>
              <dt>Quem lidera</dt><dd>Fica sabendo dos riscos a tempo de decidir e reorganizar o trabalho.</dd>
              <dt>Quem executa</dt><dd>Tem autonomia para agir e sabe quando chamar o líder.</dd>
              <dt>Quem compra</dt><dd>Recebe uma previsão confiável para organizar a obra ou a instalação.</dd>
            </dl>
          </section>
        </aside>
      </div>
    </article>`;
}
