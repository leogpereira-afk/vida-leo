export const companies = {impresilk:'Impresilk',fortemais:'Fortemais',domo:'Domo',minaslab:'MinasLab'};
export const today = '2026-12-06';
export function initialState() {
  const cases = [
    ['impresilk','Máquinas','Impressora de grande formato em manutenção','A parada coloca em risco o prazo de um lote de sinalização. O Comercial precisa de uma nova previsão.','06'],
    ['impresilk','Comercial','Cliente aguarda uma nova data de instalação','A equipe reservou a janela de montagem. Confirmar o horário depende do retorno da produção.','05'],
    ['fortemais','Financeiro','Duas propostas para a medição da obra','O gestor reuniu os dois cronogramas de desembolso para escolher a data da contratação.','05'],
    ['domo','Design','Planta revisada disponível para a apresentação','O material do encontro pode seguir para aprovação da equipe comercial.','04'],
    ['minaslab','Liderança','Escala de coleta revisada pela equipe','A coordenação registrou uma cobertura adicional para o próximo turno.','06'],
    ['impresilk','Financeiro','Previsão de materiais atualizada','O orçamento da semana já inclui a troca de insumos da produção.','03'],
    ['impresilk','Design','Prova de cor preparada para aprovação','A arte da campanha está pronta para conferência antes da impressão.','02'],
    ['impresilk','Liderança','Revisão dos combinados da produção','A equipe combinou registrar riscos de prazo antes do fim de cada turno.','01']
  ];
  const logs = cases.map(([company,sector,title,impact,day],i)=>({id:'rel'+(i+1),company,sector,title,impact,date:'2026-12-'+day,originRef:{system:({impresilk:'Painel demonstrativo da Impresilk',fortemais:'Painel demonstrativo da Fortemais',domo:'Painel demonstrativo da Domo',minaslab:'Painel demonstrativo da MinasLab'})[company],record:'DEMO-'+String(i+1).padStart(3,'0')}}));
  const decisions = [
    {id:'dec1',company:'impresilk',sector:'Máquinas',title:'Como manter a entrega com a impressora parada?',impact:'A instalação depende de escolher entre remanejar a produção e contratar apoio.',due:today,logId:'rel1'},
    {id:'dec2',company:'fortemais',sector:'Financeiro',title:'Qual cronograma de desembolso aprovar?',impact:'A escolha libera a contratação da próxima etapa da obra.',due:'2026-12-07',logId:'rel3'},
    {id:'dec3',company:'domo',sector:'Design',title:'Liberar a nova planta para o encontro?',impact:'O Comercial já pode preparar o material assim que receber a aprovação.',due:'2026-12-08',logId:'rel4'}
  ];
  const work = [
    ['impresilk','Comercial','Confirmar a janela de montagem com o cliente','Léo','2026-12-05','andamento','rel2'],
    ['impresilk','Máquinas','Obter o orçamento de manutenção','Nina','2026-12-04','aguardando',''],
    ['impresilk','Design','Revisar a prova de cor','Ivo','2026-12-06','andamento','rel7'],
    ['impresilk','Liderança','Preparar a pauta dos líderes','Léo','','aberta',''],
    ['fortemais','Financeiro','Comparar as datas das medições','Bia','2026-12-04','andamento','rel3'],
    ['domo','Comercial','Revisar a lista do encontro','Léo','2026-12-07','aberta',''],
    ['minaslab','Liderança','Validar a nova escala da coleta','Caio','2026-12-08','aberta','rel5'],
    ['impresilk','Financeiro','Conferir a previsão de insumos','Bia','2026-12-03','concluida','rel6'],
    ['fortemais','Liderança','Registrar o responsável pela medição','Bia','2026-12-02','concluida',''],
    ['domo','Design','Consolidar os ajustes da planta','Ivo','2026-12-03','concluida','rel4'],
    ['minaslab','Financeiro','Atualizar a estimativa do próximo turno','Caio','','aberta','']
  ];
  const tasks = work.map(([company,sector,title,owner,due,status,source],i)=>({id:'acao'+(i+1),company,sector,title,owner,due,status,source,created:'2026-12-01',history:[],...(status==='concluida'?{completed:due,completedAt:due}:{})}));
  logs[0].diaryDetail={type:'risco',nextStep:'Confirmar a capacidade do segundo turno com a produção.',owner:'Nina',relatedSectors:['Comercial']};
  logs[1].diaryDetail={type:'risco',nextStep:'Combinar a janela de montagem com o cliente.',owner:'Léo'};
  logs[6].diaryDetail={type:'avanco',owner:'Ivo'};
  Object.assign(tasks[1],{priority:'alta',blocker:'Aguardando o retorno da assistência técnica.',nextStep:'Cobrar a previsão de envio do orçamento.'});
  const meetings = {};
  const agendas = [
    ['impresilk',['acao1','acao3'],'Confirmar a montagem com o cliente e liberar a prova de cor.'],
    ['grupo',['acao1','acao5'],'Acompanhar os prazos de montagem e a medição da obra.']
  ];
  for(const [company,ids,summary] of agendas) {
    const id='revisao-'+company;
    meetings[company]={current:null,history:[{id,date:'2026-12-03',tasks:ids,decisions:[],summary,notes:'',logId:id+'-ata'}]};
    logs.push({id:id+'-ata',company,sector:'Liderança',date:'2026-12-03',title:'Combinados da revisão de quinta-feira',impact:summary,taskIds:ids,decisionIds:[]});
  }
  return {company:'grupo',tab:'resumo',period:'semana',taskFilter:'todas',logs,decisions,tasks,meetings};
}
