// O navegador envia somente comandos. A revisão e todas as linhas de referência
// são lidas no servidor, fora do estado geral da Central. Não há fila de envio.
const objeto = valor => valor !== null && typeof valor === 'object' && !Array.isArray(valor);
const revisao = numero => Number.isSafeInteger(numero) && numero >= 0;
const snapshot = valor => objeto(valor) && revisao(valor.revisao) &&
  Array.isArray(valor.crm_oportunidades) && Array.isArray(valor.itens_por_pedido) &&
  Array.isArray(valor.eventos) && Object.keys(valor).length === 4;

export async function atenderPlacasCrm(corpo, cracha, dono, sb, aplicar, cors) {
  const responder = (status, dados) => Response.json(dados, {
    status, headers: {...cors, 'Cache-Control': 'no-store'}
  });
  const erro = (status, mensagem) => responder(status, {erro: mensagem});
  const conflito = () => erro(409, 'O CRM foi alterado em outra sessão. Atualize e confira antes de salvar.');
  const indisponivel = () => erro(503, 'Não foi possível confirmar os dados do CRM. Atualize antes de tentar novamente.');

  // O crachá de retorno de OAuth e os demais usuários da Central não têm acesso.
  if (!dono || !cracha?.sub || cracha.sub.toLowerCase() !== dono ||
      cracha.papel !== 'dono' || cracha.uso !== '') {
    return erro(401, 'Entre com a conta do proprietário da Central.');
  }
  const leitura = objeto(corpo) && Object.keys(corpo).length === 1;
  if (corpo?.acao !== 'placasCrm' || (!leitura && (!revisao(corpo.revisao) ||
      !objeto(corpo.comando) || Object.keys(corpo).length !== 3))) {
    return erro(400, 'Informe uma leitura ou um comando com a revisão atual.');
  }
  try {
    if (!leitura && new TextEncoder().encode(JSON.stringify(corpo.comando)).length > 4 * 1024 * 1024) {
      return erro(413, 'Divida a importação em arquivos menores.');
    }
    const {data: atual, error} = await sb.rpc('leo_placas_crm_ler');
    if (error || !snapshot(atual)) return indisponivel();
    if (leitura) return responder(200, atual);
    if (corpo.revisao !== atual.revisao) return conflito();

    let novo;
    try {
      novo = aplicar(atual, corpo.comando);
    } catch {
      return erro(422, 'O comando não passou na conferência do CRM. Revise os dados.');
    }
    if (!snapshot(novo) || novo.revisao !== corpo.revisao + 1) return indisponivel();
    const gravacao = await sb.rpc('leo_placas_crm_salvar', {
      p_revisao: corpo.revisao, p_estado: novo
    });
    if (gravacao.error || typeof gravacao.data !== 'boolean') return indisponivel();
    return gravacao.data ? responder(200, novo) : conflito();
  } catch {
    // Nem as mensagens internas do banco nem o conteúdo do comando vão para logs ou respostas.
    return indisponivel();
  }
}
