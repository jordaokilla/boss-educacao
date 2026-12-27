// Formas do que as funções do esquema `educacao` devolvem (migrações *_educacao*.sql do repositório appbossao).

export type Papel = "direccao" | "secretaria" | "professor";
export type Forma = "numerario" | "multicaixa" | "transferencia";
export type TipoEscola = "colegio" | "centro_formacao" | "explicacoes";
export type Turno = "manha" | "tarde" | "noite";
export type Nivel = "iniciacao" | "primario" | "primeiro_ciclo" | "segundo_ciclo" | "formacao" | "outro";
export type EstadoMatricula = "activa" | "anulada" | "transferida" | "concluida";
export type EstadoCobranca = "aberta" | "paga" | "facturada" | "anulada";
export type Marca = "presente" | "falta" | "atraso" | "justificada";
export type DocIdent = "bi" | "cedula" | "passaporte" | "outro";

/** Estabelecimento da empresa no BOSS (Configurações › Estabelecimentos): cada um pode ter a sua escola. */
export interface Casa { id: string; nome: string }

export interface DadosEscola {
  id: string;
  nome: string;
  tipo: TipoEscola;
  largura_talao: 58 | 80;
  peso_continua: number;
  /** Nulos para o professor. */
  dia_limite: number | null;
  multa_percent: number | null;
}

export interface Eu {
  user_id: string;
  nome: string | null;
  company_id: string | null;
  empresa: string | null;
  gere_empresa: boolean;
  activo: boolean;
  modulo: "activo" | "suspenso" | "desligado";
  ja_configurado: boolean;
  demonstracao: boolean;
  bloqueio: string | null;
  papel: Papel | null;
  escola: DadosEscola | null;
  ano: { id: string; nome: string; inicio: string; fim: string } | null;
  casa?: Casa | null;
  preso_a_casas?: boolean;
  casas?: (Casa & { configurado: boolean })[];
  sem_casa?: boolean;
  escola_da_empresa?: boolean;
}

export interface MembroEquipa {
  user_id: string;
  nome: string | null;
  email: string | null;
  gere_empresa: boolean;
  papel: Papel | null;
  activo: boolean;
  casas: Casa[];
}

export interface Pessoa { user_id: string; nome: string | null }

export interface Trimestre { id: string; numero: number; inicio: string; fim: string; fechado: boolean }
export interface AnoLectivo { id: string; nome: string; inicio: string; fim: string; actual: boolean; trimestres: Trimestre[] }

export interface Disciplina { id: string; nome: string; sigla: string | null; ordem: number; activo: boolean }

export interface Classe {
  id: string;
  nome: string;
  nivel: Nivel;
  ordem: number;
  activo: boolean;
  /** Nulos para o professor. */
  propina_product_id: string | null;
  matricula_product_id: string | null;
  disciplinas: { id: string; nome: string; sigla: string | null }[];
}

export interface Turma {
  id: string;
  nome: string;
  designacao: string;
  ano_id: string;
  classe_id: string;
  classe: string;
  turno: Turno;
  sala: string | null;
  capacidade: number;
  activo: boolean;
  director_id: string | null;
  director: string | null;
  alunos: number;
  professores: { disciplina_id: string; disciplina: string; professor_id: string | null; professor: string | null }[];
}

export interface Encarregado {
  id: string;
  nome: string;
  telefone: string | null;
  email: string | null;
  nif?: string | null;
  profissao?: string | null;
  morada?: string | null;
}

export interface MatriculaResumo {
  id: string;
  turma_id: string;
  turma: string;
  numero: number | null;
  estado: EstadoMatricula;
  desconto_percent: number;
  desconto_motivo: string | null;
  bolsa_client_id: string | null;
  data: string;
}

export interface Aluno {
  id: string;
  processo: number;
  nome: string;
  nascimento: string | null;
  sexo: "f" | "m" | null;
  documento_tipo: DocIdent | null;
  documento: string | null;
  naturalidade: string | null;
  parentesco: string | null;
  observacoes: string | null;
  activo: boolean;
  idade: number | null;
  encarregado: Encarregado | null;
  matricula: MatriculaResumo | null;
  irmaos?: { id: string; nome: string; processo: number }[];
  historico?: { ano: string; turma: string; estado: EstadoMatricula }[];
}

/** O que o professor vê de um aluno da sua turma. */
export interface AlunoDaTurma { id: string; processo: number; nome: string; numero: number | null; sexo: "f" | "m" | null }

export interface EncarregadoEncontrado { id: string; nome: string; telefone: string | null; email: string | null; educandos: number }

export interface ProdutoBoss { product_id: string; nome: string; categoria: string | null; preco: number; isento: boolean; sem_motivo: boolean }
export interface Cliente { id: string; nome: string; nif: string | null }

export interface Cobranca {
  id: string;
  tipo: "matricula" | "propina";
  mes: string | null;
  descricao: string;
  valor: number;
  desconto_percent: number;
  vencimento: string;
  estado: EstadoCobranca;
  atrasada: boolean;
  multa: number;
  bolsa: string | null;
  factura: { numero: string; tipo: "FR" | "FT"; data: string; pagamento_id: string } | null;
  motivo: string | null;
}

export interface Pagamento {
  id: string;
  tipo: "FR" | "FT";
  numero: string;
  cliente: string | null;
  total: number;
  multa: number;
  bolsa: boolean;
  data: string;
  hora: string;
  aluno: { id: string; nome: string; processo: number } | null;
  linhas: { descricao: string; quantidade: number; valor: number }[];
  formas: { forma: Forma; valor: number }[];
  public_token: string | null;
  por: string | null;
}

export interface ContaAluno {
  aluno: { id: string; nome: string; processo: number };
  cliente: Cliente | null;
  encarregado: { id: string; nome: string; telefone: string | null; nif: string | null } | null;
  cobrancas: Cobranca[];
  em_atraso: number;
  meses_em_atraso: number;
  pagamentos: Pagamento[];
}

export interface Bolsa { cliente_id: string; nome: string; nif: string | null; alunos: number; por_facturar: number; valor: number; meses: string[] }

export interface Divida { aluno_id: string; nome: string; processo: number; turma: string | null; encarregado: string | null; telefone: string | null; meses: number; valor: number; desde: string }

export interface Dinheiro { numerario: number; multicaixa: number; transferencia: number; recebido: number; pagamentos: number; multas: number; bolsas_facturadas: number }

export interface Painel {
  dia: string;
  hoje: string;
  mes: string;
  mes_nome: string;
  ano: string | null;
  dinheiro: Dinheiro;
  alunos: number;
  em_divida: { alunos: number; valor: number };
  propinas_do_mes: { total: number; pagas: number; por_pagar: number; valor_por_pagar: number; vencimento: string };
  turmas: { id: string; designacao: string; capacidade: number; alunos: number }[];
  fecho: { fechado_em: string; por: string | null } | null;
}

export interface Fecho {
  dia: string;
  ja_fechado: boolean;
  dinheiro: Dinheiro;
  propinas_pagas: number;
  matriculas_pagas: number;
  novas_matriculas: number;
  pagamentos: Pagamento[];
  nota?: string | null;
  fechado_em?: string;
  por?: string | null;
  /** Só a partir da migração «cortar fraudes»: o que a direcção deve conferir no dia. */
  para_conferir?: ParaConferir[];
}

/** Um registo para a direcção conferir: fica guardado, com quem fez e quem conferiu. */
export interface ParaConferir {
  id: string;
  tipo: string;
  mensagem: string;
  valor: number | null;
  hora: string;
  por: string | null;
  visto: boolean;
  visto_por: string | null;
}

export interface FechoGuardado { dia: string; recebido: number; nota: string | null; fechado_em: string; por: string | null }

export interface Chamada {
  turma: string;
  turma_id: string;
  dia: string;
  disciplina: string | null;
  trimestre: { id: string; numero: number; fechado: boolean } | null;
  feita: boolean;
  feita_por: string | null;
  feita_em: string | null;
  alunos: { matricula_id: string; numero: number | null; nome: string; estado: Marca; nota: string | null }[];
}

export interface Faltas {
  total: { faltas: number; justificadas: number; atrasos: number };
  lista: { chamada_id: string; matricula_id: string; dia: string; disciplina: string | null; estado: Exclude<Marca, "presente">; nota: string | null; trimestre: number; fechado: boolean }[];
}

export interface Pauta {
  turma: string;
  turma_id: string;
  disciplina: string;
  disciplina_id: string;
  professor: string | null;
  trimestre: { id: string; numero: number; inicio: string; fim: string; fechado: boolean };
  peso_continua: number;
  pode_lancar: boolean;
  alunos: { matricula_id: string; numero: number | null; nome: string; continua: number | null; prova: number | null; media: number | null; classificacao: number | null }[];
}

export interface PautaTurma {
  turma: string;
  trimestre: number;
  fechado: boolean;
  director: string | null;
  disciplinas: { id: string; nome: string; sigla: string | null; lancadas: number }[];
  alunos: { matricula_id: string; numero: number | null; nome: string; notas: Record<string, number | null>; negativas: number; faltas: Faltas["total"] }[];
}

export interface EstadoTrimestre {
  id: string;
  numero: number;
  inicio: string;
  fim: string;
  fechado: boolean;
  fechado_em: string | null;
  fechado_por: string | null;
  reaberto_motivo: string | null;
  por_lancar: { turma: string; turma_id: string; disciplina: string; disciplina_id: string; professor: string | null; faltam: number }[];
}

export interface Boletim {
  escola: string;
  empresa: { nome: string; nif: string | null; morada: string | null };
  ano: string;
  aluno: { nome: string; processo: number; numero: number | null; nascimento: string | null };
  turma: string;
  turno: Turno;
  director: string | null;
  encarregado: string | null;
  peso_continua: number;
  trimestres: { id: string; numero: number; fechado: boolean; faltas: Faltas["total"] }[];
  disciplinas: {
    nome: string;
    sigla: string | null;
    notas: { trimestre: number; continua: number | null; prova: number | null; media: number | null; classificacao: number | null; provisoria: boolean }[];
    media_anual: number | null;
  }[];
  faltas: Faltas["total"];
}

// --- portal do encarregado e do aluno (migrações *_educacao_portal.sql e *_educacao_forum.sql)

export type TipoPortal = "encarregado" | "aluno";

export interface ContaPortal {
  login: string;
  activo: boolean;
  ultima_entrada: string | null;
  deve_mudar_senha: boolean;
  dado_em: string;
  cortado_em?: string | null;
  outras_escolas?: number;
}

/** O acesso ao portal de um aluno e do encarregado, na ficha do aluno. */
export interface AcessosPortal {
  sigla: string | null;
  encarregado: { id: string; nome: string; telefone: string | null; telefone_valido: boolean; conta: ContaPortal | null; conta_existente: boolean } | null;
  aluno: { pode: boolean; login: string | null; conta: ContaPortal | null };
}

/** A resposta da função `educacao-portal` (dar o acesso ou repor a senha). */
export interface AcessoDado {
  tipo: TipoPortal;
  login: string;
  nome: string;
  escola: string;
  /** A senha provisória; nula quando o telefone já tinha conta (o encarregado entra com a senha que já usa). */
  senha: string | null;
  ja_tinha_conta: boolean;
  acessos: AcessosPortal;
}

export interface Educando {
  id: string;
  nome: string;
  processo: number;
  sexo: "f" | "m" | null;
  escola: { id: string; nome: string; telefone: string | null };
  turma: { id: string; nome: string; turno: Turno; ano: string; numero: number | null } | null;
}

export interface PortalEu {
  tipo: TipoPortal;
  login: string;
  nome: string | null;
  deve_mudar_senha: boolean;
  educandos: Educando[];
}

export interface TotalFaltas { faltas: number; justificadas: number; atrasos: number }

export interface ResumoPortal {
  aluno: { id: string; nome: string; processo: number };
  escola: string;
  turma: { nome: string; turno: Turno; sala: string | null; numero: number | null; estado: EstadoMatricula; director: string | null } | null;
  trimestre: { numero: number; inicio: string; fim: string } | null;
  faltas: TotalFaltas | null;
  ultimas_faltas: { dia: string; disciplina: string | null; estado: Exclude<Marca, "presente"> }[];
  boletim: boolean;
  /** Só na conta do encarregado. */
  propinas: { em_divida: number; meses_em_divida: number; proxima: { descricao: string; valor: number; vencimento: string } | null; bolsa: string | null } | null;
}

export interface FaltasPortal {
  total: TotalFaltas | null;
  lista: { dia: string; disciplina: string | null; estado: Exclude<Marca, "presente">; trimestre: number }[];
}

export interface BoletimGuardado {
  escola: string;
  ano: string;
  aluno: { nome: string; processo: number; numero: number | null };
  turma: string;
  turno: Turno;
  director: string | null;
  trimestres: { numero: number; faltas: TotalFaltas; fechado_em: string }[];
  disciplinas: { nome: string; sigla: string | null; notas: { trimestre: number; classificacao: number | null }[]; media: number | null }[];
}

export interface BoletimPortal {
  boletim: BoletimGuardado | null;
  ano_id: string | null;
  guardado_em: string | null;
  anos: { id: string; nome: string }[];
}

export interface PropinasPortal {
  escola: { nome: string; dia_limite: number; multa_percent: number; telefone: string | null };
  bolsa: string | null;
  cobrancas: { tipo: "matricula" | "propina"; mes: string | null; descricao: string; valor: number; desconto_percent: number; vencimento: string; estado: EstadoCobranca; atrasada: boolean; multa: number; bolsa: string | null; recibo: string | null }[];
  em_divida: number;
  recibos: { numero: string | null; tipo: "FR" | "FT"; data: string; total: number; linhas: string[]; invoice_id: string | null; token: string | null }[];
}

export type ParaAviso = "encarregados" | "alunos" | "todos";

export interface AvisoEscola {
  id: string;
  titulo: string;
  texto: string;
  para: ParaAviso;
  turma: { id: string; nome: string } | null;
  autor: string;
  autor_id?: string | null;
  data: string;
}

export type EspacoForum = "encarregados" | "alunos";
export type AutorForum = "escola" | "encarregado" | "aluno";

export interface TopicoForum {
  id: string;
  titulo: string;
  texto: string;
  autor: string;
  autor_tipo: AutorForum;
  meu: boolean;
  data: string;
  ultima: string;
  respostas: number;
  fechado: boolean;
  oculto: boolean;
}

export interface EuForum { nome: string; tipo: AutorForum; moderador: boolean }

export interface Forum {
  turma: { id: string; nome: string };
  espaco: EspacoForum;
  eu: EuForum;
  topicos: TopicoForum[];
}

export interface Conversa extends TopicoForum {
  turma_id: string;
  espaco: EspacoForum;
  eu: EuForum;
  mensagens: { id: string; texto: string; autor: string; autor_tipo: AutorForum; meu: boolean; data: string; oculto: boolean }[];
}

/** A resposta de uma função *_sem_rede (chamada ou notas feitas no aparelho, talvez sem internet). */
export interface RespostaSemRede {
  envio: string;
  accao: "chamada" | "notas";
  /** feito: ficou como se fez; ultrapassado: alguém guardou depois e ficou o mais recente (no todo ou em parte); recusado: não ficou. */
  estado: "feito" | "ultrapassado" | "recusado";
  mensagem: string | null;
  feita_em: string;
  recebido_em: string;
  repetido: boolean;
}
