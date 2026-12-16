import type { Metadata } from 'next';
import { LegalDoc, LegalSection } from '@/components/legal-doc';
import { legalEntity } from '@/lib/legal-entity';

// O controlador vem do ambiente da instância (`LEGAL_ENTITY_*`), lido a cada
// requisição: trocar no painel vale sem novo build.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Política de Privacidade — Fatia',
  description: 'Quais dados o Fatia coleta, por quê, e como você exerce seus direitos.',
};

/** Atualizar sempre que o conteúdo mudar de forma material. */
const LAST_UPDATED = '15 de dezembro de 2026';

export default function PrivacyPage() {
  const controlador = legalEntity();
  return (
    <LegalDoc title="Política de Privacidade" lastUpdated={LAST_UPDATED}>
      <LegalSection title="Resumo">
        <p>
          O Fatia registra o que você come e treina para você acompanhar seu progresso. Nada disso é
          vendido, compartilhado com terceiros ou usado para publicidade.
        </p>
        <p>
          O Fatia é software livre e pode ser auto-hospedado. Esta política cobre a{' '}
          <strong>instância pública oficial</strong>. Se você usa uma instância própria, quem
          responde pelos dados é quem a opera.
        </p>
      </LegalSection>

      <LegalSection title="Quem é o controlador">
        {controlador ? (
          <p>
            <strong>{controlador.name}</strong>
            {controlador.document ? <>, CNPJ {controlador.document}</> : null}, responsável por esta
            instância e pelas decisões sobre os seus dados.
            {controlador.dpoEmail ? (
              <>
                {' '}
                Encarregado de dados (DPO):{' '}
                <a href={`mailto:${controlador.dpoEmail}`}>{controlador.dpoEmail}</a>.
              </>
            ) : null}
          </p>
        ) : (
          <p>
            Quem opera esta instância do Fatia. Contato pelas{' '}
            <a href="https://github.com/ThiagoCarreiraVallim/fatia/issues">issues do GitHub</a> ou
            pelo e-mail de suporte publicado no repositório.
          </p>
        )}
      </LegalSection>

      <LegalSection title="Quais dados coletamos">
        <p>Somente o que você registra, mais o mínimo necessário para autenticar:</p>
        <ul>
          <li>
            <strong>Identificação:</strong> e-mail e nome, vindos do provedor de login. Não
            armazenamos sua senha — a autenticação é feita pelo Logto.
          </li>
          <li>
            <strong>Perfil:</strong> o que você informar entre altura, fuso horário, data de
            nascimento, sexo biológico, nível de atividade e objetivo (usados para sugerir metas),
            apelido e bio das comunidades, foto de perfil e quem a vê, telefone para WhatsApp e as
            unidades em que o app mostra carga e distância.
          </li>
          <li>
            <strong>Alimentação:</strong> refeições, alimentos, quantidades, macros e
            micronutrientes; os alimentos, porções e refeições que você salva; metas nutricionais; o
            plano alimentar que a equipe de uma comunidade mandou; e as fotos das refeições, se você
            escolher guardá-las.
          </li>
          <li>
            <strong>Treino:</strong> planos, sessões, exercícios, cargas, repetições e tempos;
            cardio, recordes, blocos de treino, a agenda de treinos e como você se sentiu depois de
            treinar; os planos que a equipe mandou.
          </li>
          <li>
            <strong>Peso e medidas:</strong> peso corporal e avaliações físicas (circunferências,
            dobras, bioimpedância, pressão e frequência cardíaca de repouso).
          </li>
          <li>
            <strong>Hábitos:</strong> água, passos, os hábitos que você cria e marca, a sua
            sequência de dias e as conquistas.
          </li>
          <li>
            <strong>Metas:</strong> metas pessoais e o histórico das suas metas.
          </li>
          <li>
            <strong>Memórias e conversas com a IA:</strong> as memórias que você pede para a IA
            guardar (como &ldquo;sou vegetariana&rdquo;) e as conversas do chat do Fatia.
          </li>
          <li>
            <strong>Lembretes e avisos:</strong> os lembretes que você cria, as preferências de
            aviso e a central de avisos do sino.
          </li>
          <li>
            <strong>Comunidades:</strong> as comunidades em que você está; os posts, comentários,
            reações e votos que você publica; a sua participação nos desafios, com o apelido do
            ranking; o &ldquo;Vou&rdquo; nas aulas; as respostas aos questionários da equipe; e quem
            você bloqueou.
          </li>
          <li>
            <strong>Compartilhamento com profissionais:</strong> o que você liberou para a equipe de
            cada comunidade e a trilha de quem leu seus dados. Se você é da equipe, também os dados
            que seus alunos liberaram para você.
          </li>
          <li>
            <strong>Apps de IA conectados:</strong> qual app de IA você conectou ao Fatia, quando
            conectou e quando ele usou a conexão pela última vez.
          </li>
          <li>
            <strong>Plano:</strong> se você assina o PRO, a origem (web ou loja), o status, o
            intervalo e as datas da assinatura. A base legal é a execução do contrato.
          </li>
          <li>
            <strong>Fotos que você manda no chat:</strong> são passageiras. Ficam guardadas por até
            24 horas, para a conversa mostrar a foto de que fala, e depois são apagadas — a mensagem
            continua, sem a foto. A exceção é a foto que vira a foto de uma refeição registrada,
            quando você escolheu guardar as fotos das refeições: aí ela vale o que vale a foto do
            prato. Antes de guardar, a imagem é reduzida e regravada sem metadado nenhum (sem
            localização, aparelho ou horário). Só você vê, por um link que vence em minutos, e ela
            entra no seu export. Apagar a conversa apaga as fotos dela; apagar a conta apaga todas.
          </li>
        </ul>
        <p>
          Dados de saúde são <strong>dados pessoais sensíveis</strong> pela LGPD (art. 5º, II). A
          base legal para tratá-los é o seu <strong>consentimento</strong>, dado ao criar a conta e
          registrar informações — e revogável a qualquer momento apagando a conta.
        </p>
        <p>
          Se você entra numa comunidade dentro do Fatia — uma academia, um treinador, um grupo de
          corrida —, o consentimento passa a ter um segundo nível, e ele é{' '}
          <strong>por categoria</strong>: ao entrar, você escolhe o que a <strong>equipe</strong> da
          comunidade (o dono, os profissionais e os criadores de conteúdo) pode ver — treino,
          alimentação, peso e medidas, água e passos, metas. Nada vem marcado, e recusar tudo ainda
          deixa você entrar. Os outros membros nunca veem nada seu. Quem entra na equipe depois
          recebe o mesmo que você escolheu; quem sai dela perde o acesso. Dá também para ajustar por
          pessoa da equipe.
        </p>
        <p>
          Você pode ver quem tem acesso, mudar as categorias e cortar o acesso a qualquer momento,
          na tela da comunidade ou pedindo à sua IA; sair da comunidade corta o acesso de toda a
          equipe. Cortar vale a partir da próxima requisição de quem lia — não é
          &ldquo;instantâneo&rdquo;, é uma requisição. Se a comunidade convidar você por e-mail,
          guardamos esse endereço no convite só até 30 dias depois de ele ser usado ou vencer.
        </p>
        <p>
          A academia pode ver <strong>estatísticas agregadas</strong> — quantas pessoas treinam de
          manhã, como a frequência do grupo variou no mês. Você entra nessa contagem só se{' '}
          <strong>ativar a participação</strong>, que vem desligada, e ela é diferente de autorizar
          um profissional: ninguém passa a ver nada seu, você passa a fazer parte de um número. Só
          entram dados de <strong>engajamento</strong> — frequência, horário, tempo desde o último
          treino. Peso, medidas e alimentação não entram nessa conta, em hipótese alguma.
        </p>
        <p>
          E um número só aparece se houver gente suficiente por trás dele: recortes com menos de
          cinco pessoas são omitidos — junto com os vizinhos que forem necessários para que o que
          sobrou escondido não possa ser deduzido por subtração. A academia escolhe entre recortes
          prontos; ela não monta o próprio filtro, não existe recorte por idade ou sexo, e os
          rótulos vêm de uma lista nossa — nunca de um texto que você escreveu. A metodologia
          completa, com o que ela <em>não</em> protege, está publicada em{' '}
          <a href="https://github.com/ThiagoCarreiraVallim/fatia/blob/main/docs/AGGREGATION_POLICY.md">
            docs/AGGREGATION_POLICY.md
          </a>{' '}
          — é para ser conferida, não para ser acreditada.
        </p>
        <p>
          Toda leitura dos seus dados por um profissional fica <strong>registrada</strong>,
          inclusive as tentativas <em>barradas</em>, e você lê esse registro quando quiser. O
          registro guarda que houve leitura — data, categoria e quem — e nunca o conteúdo lido.
        </p>
      </LegalSection>

      <LegalSection title="Para que usamos">
        <p>Só para o Fatia funcionar para você:</p>
        <ul>
          <li>mostrar, somar e comparar o que você registra: o diário, o progresso e as metas;</li>
          <li>
            deixar a sua IA ler e registrar no Fatia o que você pede, pelo conector ou pelo chat;
          </li>
          <li>mostrar à equipe de uma comunidade só o que você liberou;</li>
          <li>mandar os lembretes e avisos que você ligou;</li>
          <li>cobrar o PRO, se você assina;</li>
          <li>manter o serviço seguro e investigar erros.</li>
        </ul>
        <p>
          Não usamos seus dados para publicidade, não os vendemos e não os usamos para treinar
          modelo de IA.
        </p>
      </LegalSection>

      <LegalSection title="O que NÃO coletamos">
        <ul>
          <li>
            <strong>Fotos do reconhecimento de refeição.</strong> Se você usa o{' '}
            <strong>reconhecimento de refeição por foto</strong> no aplicativo, a imagem{' '}
            <em>transita</em> pelo servidor do Fatia e segue para um provedor de visão, sem os
            metadados (veja abaixo); ela não é gravada em lugar nenhum e não fica vinculada a você.
            Se você fotografa uma refeição na sua própria IA, pelo conector, a imagem não passa pelo
            Fatia em momento algum. A exceção é a foto que você manda <em>no chat</em>, que fica
            guardada por até 24 horas (veja acima).
          </li>
          <li>
            <strong>Senhas.</strong> Ficam no provedor de identidade, não conosco.
          </li>
          <li>
            <strong>Cartão e CPF.</strong> Se você assina o PRO pela web, o CPF vai ao processador
            de pagamento para emitir a cobrança e não é guardado pelo Fatia; dados de cartão nunca
            passam por nós. Guardamos só o identificador da assinatura, o status e as datas.
          </li>
          <li>
            <strong>Localização, contatos, agenda</strong> ou qualquer dado do seu dispositivo além
            do que você digita.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Cookies e rastreamento">
        <p>
          <strong>Não usamos analytics, pixels de rastreamento nem cookies de publicidade.</strong>{' '}
          Não há Google Analytics, Meta Pixel ou equivalente.
        </p>
        <p>O único cookie é o de sessão, estritamente necessário:</p>
        <ul>
          <li>
            <strong>Cookie de sessão</strong> — mantém você logado. Criptografado,{' '}
            <code>httpOnly</code>, enviado apenas para o próprio domínio. Sem ele não há como usar o
            app logado.
          </li>
        </ul>
        <p>
          Como não há cookie não-essencial, não existe banner de consentimento de cookies a exibir.
        </p>
      </LegalSection>

      <LegalSection title="Inteligência artificial">
        <p>
          Existem <strong>dois caminhos</strong> de IA no Fatia, e eles tratam seus dados de formas
          bem diferentes. Ler os dois é o único jeito de saber o que acontece com a sua foto.
        </p>

        <p>
          <strong>1. A sua IA, pelo conector (é como o Fatia funciona hoje).</strong> Você liga um
          app de IA à sua conta do Fatia — o Claude, o ChatGPT ou outro que use o protocolo aberto
          MCP — e conversa. Quem lê a foto do prato é a <em>sua</em> IA — sua conta, sua assinatura
          —, e o Fatia recebe só o resultado já em texto. A imagem{' '}
          <strong>nunca chega até nós</strong>. Para responder e registrar, a sua IA lê e grava no
          Fatia os dados das categorias acima que o seu pedido envolver, e o que ela lê vai para a
          conversa no app dela.
        </p>

        <p>
          O que acontece com a conversa dentro do app de IA é regido pela política do fornecedor
          dele, não por esta: no Claude, a{' '}
          <a href="https://www.anthropic.com/legal/privacy">política de privacidade da Anthropic</a>
          ; no ChatGPT, a{' '}
          <a href="https://openai.com/policies/privacy-policy/">
            política de privacidade da OpenAI
          </a>
          ; em outro app, a de quem o oferece. Para desconectar, remova o conector no app da sua IA.
        </p>

        <p>
          <strong>2. A IA hospedada pelo Fatia.</strong> Reconhecer a foto ou o áudio sem você
          precisar de uma assinatura de IA própria. É o caso do{' '}
          <strong>reconhecimento de refeição por foto</strong>: a imagem sai do seu aparelho, passa
          pelo servidor do Fatia sem ser gravada, e chega a um <strong>provedor de visão</strong>{' '}
          através do <strong>OpenRouter</strong>, que encaminha a chamada ao modelo{' '}
          <strong>GLM 5.3 Flash</strong>, da Z.ai. O resultado volta como uma sugestão que{' '}
          <strong>você confirma antes de virar refeição</strong> — nada é registrado sem a sua
          revisão.
        </p>

        <p>
          O <strong>assistente de chat</strong> do aplicativo usa o mesmo caminho. Nele, o que chega
          ao modelo é o que você escreve na conversa e os dados da sua conta que o assistente
          consulta para responder — o que você comeu, seu progresso, seus treinos. Registrar algo
          pelo chat sempre passa pela sua confirmação.
        </p>

        <p>
          O <strong>ditado por voz</strong> do chat também vai pelo <strong>OpenRouter</strong>, mas
          a outro modelo: o <strong>Gemini 3.5 Flash Lite</strong>, do Google, porque o GLM não ouve
          áudio. Ele recebe só o áudio e devolve o texto, que volta para o campo de mensagem: nada é
          enviado sem você ler e mandar. O áudio vai sem nome, e-mail ou id de conta, mas a sua voz
          em si pode identificar você; por isso ele segue as mesmas regras de retenção zero do
          resto, e cada gravação vai até dois minutos e meio.
        </p>

        <p>
          Esta segunda opção depende de configuração: cada instância decide se a liga. Na instância
          pública ela só será ativada com <strong>consentimento específico seu</strong>. Se você
          auto-hospeda, quem decide é você — e o endereço que você escolher está sujeito às mesmas
          regras abaixo.
        </p>

        <p>Valem as regras abaixo — todas verificáveis no código aberto:</p>
        <ul>
          <li>
            <strong>Consentimento separado e específico.</strong> Não vem embutido no aceite geral
            nem no cadastro. Quem nunca usar IA hospedada nunca precisa consentir com nada, porque o
            registro manual não usa IA alguma. Você pode revogar depois, e a revogação vale para a
            próxima chamada.
          </li>
          <li>
            <strong>O Fatia não guarda nada no caminho.</strong> No reconhecimento por foto e no
            ditado, a imagem e o áudio existem em memória durante a requisição e somem com ela: não
            há bucket, não há disco, não há coluna. Isso vale para o que <em>nós</em> operamos, e é
            verificável no código aberto. A foto mandada no chat é a exceção: ela fica guardada por
            até 24 horas, ou com a refeição que ela virou.
          </li>
          <li>
            <strong>Cada chamada exige retenção zero.</strong> O OpenRouter é um roteador: o mesmo
            modelo é servido por várias empresas, cada uma com a sua política. Toda chamada do Fatia
            leva no próprio pedido <code>zdr: true</code>, que só aceita as empresas que não guardam
            o conteúdo, e <code>data_collection: &quot;deny&quot;</code>, que só aceita as que não o
            usam para treinar. Se nenhuma empresa que serve o modelo cumprir as duas, a chamada é{' '}
            <em>recusada</em>. Está no código, e não numa caixa marcada no painel de alguém: uma
            promessa que depende de configuração de painel ninguém consegue conferir, e esta some do
            repositório se for removida. A exceção é a busca na web do chat: a pergunta buscada vai
            ao buscador, que não está coberto pela retenção zero (ver a lista de quem recebe dados).
          </li>
          <li>
            <strong>Dentro do fornecedor, quem responde é a política dele.</strong> Não temos como
            executar código no OpenRouter nem nas empresas para as quais ele encaminha, então não
            afirmamos o que elas fazem por dentro — afirmamos o que o pedido exige, e que só são
            aceitas as que declaram cumprir retenção zero e não-treinamento.
          </li>
          <li>
            <strong>A localização é removida antes do envio.</strong> Fotos carregam EXIF, que pode
            incluir as coordenadas de GPS de onde você estava. O aplicativo remove esses metadados
            no seu aparelho, antes de a imagem sair.
          </li>
          <li>
            <strong>No reconhecimento por foto ou áudio, você não vai junto.</strong> O que sai é a
            imagem (ou o áudio) e a pergunta. Não vai seu e-mail, seu nome, nem qualquer
            identificador seu — do lado do provedor, uma chamada é indistinguível da seguinte. O
            chat é diferente por natureza: para responder sobre a sua conta, o assistente precisa
            ler dados dela, e o que ele lê vai junto da conversa.
          </li>
          <li>
            <strong>Seus dados não são usados para treinar modelo.</strong> Não é uma expectativa: é
            exigido em cada chamada, e um fornecedor que não declare essa garantia não recebe a
            chamada.
          </li>
          <li>
            <strong>Transferência internacional.</strong> Os servidores do gateway e do provedor de
            modelo ficam fora do Brasil. A LGPD permite (art. 33), e é por isso que este item está
            escrito aqui em vez de omitido.
          </li>
          <li>
            <strong>Trocar de fornecedor exige mudar o código.</strong> Duas listas ficam no
            repositório, e não numa configuração de servidor: o <em>endereço</em> para onde o
            conteúdo pode ser enviado e os <em>modelos</em> autorizados a recebê-lo. São duas porque
            uma não implica a outra — um endereço não revisado pode servir um modelo que está nesta
            política. Se alguém apontar o sistema para qualquer um dos dois fora do que está aqui, a
            chamada é <em>recusada</em> antes de qualquer byte sair, em vez de executada. É o
            mecanismo que impede este texto de ficar desatualizado sem ninguém perceber.
          </li>
        </ul>

        <p>
          <strong>Se você auto-hospeda o Fatia</strong> com um modelo rodando na sua própria
          máquina, nada disso se aplica: não há terceiro envolvido, porque o dado não sai de onde
          você o instalou.{' '}
        </p>
      </LegalSection>

      <LegalSection title="Com quem compartilhamos">
        <p>
          Ninguém, para fins próprios. Recebem dados seus só quem você escolhe e os serviços que
          fazem o Fatia funcionar:
        </p>
        <ul>
          <li>
            <strong>O app de IA que você conecta</strong> (o Claude, da Anthropic; o ChatGPT, da
            OpenAI; ou outro app com MCP) — só depois de você conectar, e só o que a sua IA lê para
            atender o seu pedido. Dali em diante vale a política do fornecedor (veja{' '}
            <strong>Inteligência artificial</strong>).
          </li>
          <li>
            <strong>A equipe das comunidades em que você entra</strong> — só as categorias que você
            liberou, enquanto estiverem liberadas.
          </li>
          <li>
            <strong>Provedor de identidade (Logto)</strong> — autenticação. Recebe e-mail e senha,
            não recebe seus dados de saúde.
          </li>
          <li>
            <strong>Provedor de infraestrutura</strong> — hospeda o servidor e o banco.
          </li>
          <li>
            <strong>Cloudflare R2</strong> — armazena as fotos que você manda no chat e as imagens
            publicadas nas comunidades. Guarda o arquivo, sem seu nome nem e-mail junto.
          </li>
          <li>
            <strong>Exa, pelo OpenRouter</strong> — quando o assistente do chat busca algo na web, o
            buscador recebe só o texto da pergunta que vai ser buscada. Essa pergunta é escrita numa
            chamada à parte ao modelo, que vê só a partir da sua última mensagem — não o seu perfil,
            as memórias, os dados da conta nem o resto da conversa —, e passa por um filtro que tira
            e-mail, telefone e documento. Se você puser seu nome na própria mensagem, ele pode ir
            junto. A primeira busca só acontece depois que você concorda, num cartão que mostra a
            pergunta; dá para desligar a busca no topo do chat. A busca fica fora da retenção zero:
            o buscador segue a política dele para a consulta.
          </li>
          <li>
            <strong>Asaas</strong> — processa a assinatura do PRO feita pela web. Recebe nome,
            e-mail e CPF para emitir a cobrança, e os dados de pagamento você informa direto a ele.
            Não recebe seus dados de saúde.
          </li>
          <li>
            <strong>Apple, Google e RevenueCat</strong> — na assinatura feita no aplicativo, a loja
            processa o pagamento e a RevenueCat nos informa o estado da compra. Recebem só o
            identificador da sua conta no Fatia, sem e-mail e sem dados de saúde.
          </li>
          <li>
            <strong>Open Food Facts</strong> — consultado quando você escaneia o código de barras de
            um produto no aplicativo. Recebe <strong>apenas o número do código de barras</strong>:
            sem token, sem cookie, sem identificador seu e sem nada do que você registrou. Do lado
            deles a consulta é indistinguível de uma anônima, e a imagem da câmera nunca sai do seu
            aparelho.
          </li>
          <li>
            <strong>OpenRouter e o provedor de visão</strong> (modelo GLM 5.3 Flash, da Z.ai) —
            somente quando a IA hospedada está ativa nesta instância e você consentiu com ela. No
            reconhecimento por foto, recebem a imagem e a pergunta,{' '}
            <strong>sem nenhum identificador seu</strong>: não vai e-mail, nome, nem id de conta. No
            chat, recebem a conversa e os dados da conta que o assistente consulta para responder. A
            foto vai <strong>sem os metadados que localizam a pessoa</strong> — o EXIF, que inclui
            as coordenadas de onde você estava, é removido no seu aparelho antes do envio. Cada
            chamada exige <strong>retenção zero</strong> e proíbe o uso para treino; o fornecedor
            que não cumprir não recebe a chamada. Veja <strong>Inteligência artificial</strong>.
          </li>
          <li>
            <strong>OpenRouter e o provedor de voz</strong> (modelo Gemini 3.5 Flash Lite, do
            Google) — somente quando a IA hospedada está ativa nesta instância, você consentiu com
            ela e usa o ditado do chat. Recebem o áudio gravado e o pedido de transcrição,{' '}
            <strong>sem nenhum identificador seu</strong> junto — a voz, em si, pode identificar
            quem fala. Valem as mesmas exigências de retenção zero e de não-treinamento.
          </li>
          <li>
            <strong>Serviços de aviso</strong> — somente se você ligar os avisos no app ou no
            navegador. No celular, os avisos passam pela <strong>Expo</strong> e pela{' '}
            <strong>Apple</strong> ou pelo <strong>Google</strong>; no navegador, pelo serviço de
            push dele (Google, Mozilla, Apple ou Microsoft). Recebem o texto do aviso — que{' '}
            <strong>nunca traz dado de saúde</strong> nem o que alguém escreveu, só coisas como
            &quot;Sua resposta está pronta&quot; — e o endereço do aparelho ou do navegador.
            Desligar os avisos ou sair da conta no app apaga esse endereço.
          </li>
          <li>
            <strong>Langfuse</strong> (servidores nos Estados Unidos) — somente quando ativado nesta
            instância, para investigarmos erros e medirmos a qualidade das respostas da IA. Recebe o
            registro técnico de cada uso da IA (conversa, foto do prato, rótulo, ditado e título da
            conversa): a pergunta e a resposta, o nome das consultas e dos registros que o
            assistente fez ou propôs, o que as consultas de registro devolveram (refeições,
            alimentos, água, passos, peso e medidas, treino e metas), se você aprovou ou recusou uma
            alteração e a avaliação 👍/👎 que você der — tudo com{' '}
            <strong>e-mail, CPF, CNPJ e telefone mascarados</strong> —, além do modelo usado, do
            tempo e do custo. <strong>Não recebe suas fotos</strong> (no lugar vai só a marca
            “imagem”), seus áudios, o comentário livre da avaliação, seu perfil (nome, apelido, data
            de nascimento, telefone, foto), o que as consultas de conta, comunidade e lembretes
            devolveram (vai só o tamanho), nem seu e-mail ou id de conta — no lugar do id vai um
            código que não leva ao seu cadastro. Se alguém da equipe da sua comunidade usar o
            assistente da equipe, nada do que ele consultou sobre você vai ao Langfuse; a pergunta e
            a resposta dessa pessoa vão, mascaradas como as suas, e podem citar seu nome. Os
            registros são apagados pelo próprio Langfuse em até 30 dias.
          </li>
        </ul>
        <p>
          Não vendemos, alugamos nem cedemos dados. Só entregamos algo a autoridade pública mediante
          ordem judicial válida.
        </p>
      </LegalSection>

      <LegalSection title="Por quanto tempo guardamos">
        <p>
          Seus registros ficam <strong>enquanto a conta existir</strong>: perfil, alimentação,
          treino, peso e medidas, hábitos, metas, memórias, conversas do chat, lembretes, o que você
          liberou à equipe e a trilha de quem leu. Não há prazo automático, porque o histórico é o
          que mostra o seu progresso. Você apaga cada registro quando quiser, e ao apagar a conta
          todos os dados vinculados a ela são removidos do banco imediatamente, em cascata.
        </p>
        <p>Alguns dados têm prazo menor:</p>
        <ul>
          <li>
            <strong>Fotos do chat:</strong> 24 horas, menos a que virou foto de uma refeição.
          </li>
          <li>
            <strong>Fotos das refeições:</strong> enquanto a refeição existir, se você escolheu
            guardá-las. A que não virou refeição é apagada em até 2 horas.
          </li>
          <li>
            <strong>Foto de check-in de desafio:</strong> até 30 dias depois do fim do desafio.
          </li>
          <li>
            <strong>Gravação automática da IA:</strong> a cópia que permite o Desfazer fica 24
            horas; depois fica só o registro de que a gravação aconteceu.
          </li>
          <li>
            <strong>Central de avisos do sino:</strong> 90 dias.
          </li>
          <li>
            <strong>E-mail de quem foi convidado para uma comunidade:</strong> 30 dias depois de o
            convite ser usado, vencer ou ser revogado.
          </li>
          <li>
            <strong>Link de exportação dos seus dados:</strong> 24 horas.
          </li>
          <li>
            <strong>Conexão com o app de IA:</strong> o registro de qual app você conectou fica
            enquanto a conta existir. Dos tokens de acesso guardamos só uma impressão (hash), que é
            apagada quando o token vence; o de renovação vence em até 90 dias.
          </li>
          <li>
            <strong>O que você publica numa comunidade:</strong> enquanto a comunidade existir, ou
            até você apagar. Apagar a conta apaga tudo o que você publicou.
          </li>
          <li>
            <strong>Endereço do aparelho para avisos:</strong> até você desligar os avisos ou sair
            da conta no app.
          </li>
          <li>
            <strong>Logs técnicos:</strong> 7 dias no coletor de logs; no servidor, as linhas mais
            antigas saem quando o arquivo passa do limite de tamanho. Eles não trazem nada do que
            você comeu, pesou ou treinou.
          </li>
          <li>
            <strong>Registro técnico da IA no Langfuse:</strong> até 30 dias, quando ativado.
          </li>
          <li>
            <strong>Custo de cada uso da IA hospedada:</strong> o custo e o modelo usado ficam
            depois de a conta ser apagada, sem nada que leve a você.
          </li>
        </ul>
        <p>
          <strong>Backups:</strong> o banco tem uma cópia por dia, guardada por 7 dias, e uma cópia
          externa cifrada, guardada por 30 dias. Por isso um dado apagado pode continuar nas cópias
          por até 30 dias, até elas girarem. As fotos e imagens têm uma cópia que acompanha o
          armazenamento: o que é apagado some dela em até 24 horas, e a versão antiga do arquivo
          dura até 7 dias.
        </p>
        <p>
          Detalhes de retenção, do que é registrado em log e do que <em>não</em> é: veja{' '}
          <a href="https://github.com/ThiagoCarreiraVallim/fatia/blob/main/docs/DATA_RETENTION.md">
            docs/DATA_RETENTION.md
          </a>
          .
        </p>
      </LegalSection>

      <LegalSection title="Créditos de dados de terceiros">
        <p>
          Os dados de produtos embalados lidos pelo scanner de código de barras vêm do{' '}
          <a href="https://world.openfoodfacts.org">Open Food Facts</a>, uma base colaborativa e
          aberta, disponibilizada sob a licença{' '}
          <a href="https://opendatacommons.org/licenses/odbl/1-0/">
            Open Database License (ODbL) 1.0
          </a>
          . A ficha de cada produto também é creditada na tela onde ela aparece, com link para a
          origem — que é por onde qualquer pessoa pode corrigir um rótulo errado.
        </p>
        <p>
          A tabela de alimentos in natura é a TACO (Unicamp). Nenhuma das duas bases recebe dados
          seus.
        </p>
      </LegalSection>

      <LegalSection title="Seus direitos">
        <p>Pela LGPD (art. 18) você pode, a qualquer momento:</p>
        <ul>
          <li>
            <strong>Acessar e portar</strong> seus dados — em Você › Exportar meus dados, ou pedindo
            à sua IA (&ldquo;exporte meus dados do Fatia&rdquo;), você recebe um link para um
            arquivo JSON com tudo. O link vale 24 horas; o arquivo é montado na hora do download e
            não fica guardado no servidor.
          </li>
          <li>
            <strong>Corrigir</strong> qualquer registro — o app e a sua IA editam tudo.
          </li>
          <li>
            <strong>Eliminar</strong> a conta e todos os dados — em Você › Apagar minha conta, pela
            web em <a href="/apagar-conta">fat.ia.br/apagar-conta</a> ou pedindo à sua IA. É
            irreversível e exige confirmação explícita.
          </li>
          <li>
            <strong>Revogar o consentimento</strong> — para a equipe de uma comunidade, ou para uma
            pessoa dela, cortando o acesso sem apagar nada seu. Para o tratamento como um todo,
            apagar a conta é a forma direta.
          </li>
          <li>
            <strong>Desconectar a sua IA</strong> — removendo o conector no app dela (no Claude, no
            ChatGPT ou em outro).
          </li>
          <li>
            <strong>Saber quem acessou</strong> — a lista de quem pode ver o quê, e o registro de
            cada leitura feita pela equipe de uma comunidade, tentativas barradas incluídas.
          </li>
        </ul>
        <p>
          Todos estão disponíveis sem intermediário: você não precisa abrir um pedido nem esperar
          resposta.
        </p>
      </LegalSection>

      <LegalSection title="Segurança">
        <p>
          Todo tráfego usa HTTPS. Toda requisição exige token válido, e cada consulta ao banco é
          escopada ao seu usuário. A <em>única</em> exceção é o profissional que você autorizou, na
          categoria que você autorizou — e ela passa por um único ponto do código, auditado e
          registrado. O modelo de ameaças e as camadas de defesa são públicos em{' '}
          <a href="https://github.com/ThiagoCarreiraVallim/fatia/blob/main/docs/THREAT_MODEL.md">
            docs/THREAT_MODEL.md
          </a>
          , incluindo o que <em>não</em> está protegido.
        </p>
        <p>
          Nenhum sistema é imune. Se identificar uma vulnerabilidade, veja{' '}
          <a href="https://github.com/ThiagoCarreiraVallim/fatia/blob/main/SECURITY.md">
            SECURITY.md
          </a>
          .
        </p>
      </LegalSection>

      <LegalSection title="Menores de idade">
        <p>
          O Fatia não é destinado a menores de 18 anos. Não coletamos intencionalmente dados de
          menores. Se isso ocorreu, entre em contato para removermos.
        </p>
      </LegalSection>

      <LegalSection title="Mudanças nesta política">
        <p>
          Alterações materiais serão anunciadas no repositório. O histórico completo de alterações
          desta página está no Git — o que é uma vantagem de o projeto ser aberto: você pode auditar
          exatamente o que mudou e quando.
        </p>
      </LegalSection>
    </LegalDoc>
  );
}
