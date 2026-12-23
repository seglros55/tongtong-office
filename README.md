# 통통사무실

**AI가 일하는 동안, 심심하지 말라고 만든 사무실**

Claude Code가 일하면 픽셀 직원이 출근해요. 파일을 읽으면 책장으로 가고, 명령을 돌리면 터미널 앞에 서고, 허락이 필요하면 손을 들어요. 기다리는 동안 고양이를 쓰다듬고, 어항에서 낚시하고, 친구를 초대해서 노세요.

![통통사무실](docs/demo.gif)

> **In English:** A tiny pixel office that brings your Claude Code sessions to life while you wait. Each session is a worker who walks to the bookshelf, terminal or desk as tools run, and raises a hand when it needs your permission. Pet the cats, go fishing in the tank, or invite friends by link. Windows only for now, and the interface is in Korean. To try it: `npm run setup -- --no-hooks`, then `npm run demo`.

## 시작하기

윈도우, [Node.js](https://nodejs.org) 20 이상, [Git](https://git-scm.com)이 필요해요. 한 줄씩 실행하세요.

```powershell
git clone https://github.com/seglros55/tongtong-office
cd tongtong-office
npm run setup
npm start
```

그다음 Claude Code를 새로 시작하면 직원이 출근해요. 바탕화면의 「통통사무실」로도 열 수 있어요.

먼저 구경만 하고 싶다면 Claude Code 설정을 건드리지 않고 이렇게 하세요.

```powershell
npm run setup -- --no-hooks
npm run demo
```

## 할 수 있는 것

- **직원 구경:** 세션 하나가 직원 한 명이에요. 실패하면 먹구름이 뜨고, 일을 마치면 커피를 마셔요.
- **허락하기:** 직원이 손을 들면 노란 글자나 결재판을 눌러 허락하거나 반려해요. 결재판에는 「결재해 주세요」만 나오고 명령이나 파일 내용은 나오지 않아요. 내용을 보려면 「앱에서 볼게요」를 눌러요. 답하지 않으면 원래 Claude Code 확인 창으로 넘어가요. 사무실이 혼자 허락하는 일은 없어요.
- **고양이와 강아지:** 환경설정에서 15종 가운데 셋을 골라요. 쓰다듬고, 밥과 츄르를 주고, 이름을 지어 줘요.
- **어항 낚시:** 낚싯대를 옮겨 물고기를 모아요. 고양이가 훔쳐 가기도 해요.
- **책장:** 시, 수필, 그림일기를 쓰고, 옛 시와 단편을 읽어요.
- **게임기 TV:** 통통 오락실의 수학 게임과 번외 게임을 해요.
- **친구 초대:** 링크 하나로 휴대폰에서도 들어와요. 채팅, 방명록, 눈싸움을 해요.
- **띠 모드:** 방 대신 직원들이 작업 표시줄 위를 걸어 다녀요.

자세한 설명은 [설명서](docs/guide.md)에 있어요.

## 내 컴퓨터에 남는 것

- `npm run setup`은 `~/.claude/settings.json`에 훅을 덧붙여요. 원래 설정은 그대로 두고 바꾸기 전 파일도 남겨요.
- 어떤 도구를 썼는지, 파일 이름, 명령의 앞부분이 `~/.tongtong-office`에 남아요. 열쇠나 비밀번호처럼 보이는 값은 가려요. 요청 글과 답변은 남기지 않아요.
- 이 기록은 밖으로 보내지 않아요. 친구를 초대해도 세션 이름, 파일, 명령은 가지 않아요.
- 초대는 기본으로 같은 와이파이에서만 돼요. 인터넷으로 초대하려면 [내 중계 서버](docs/guide.md#인터넷으로-초대중계-서버)를 올려야 해요.
- 컴퓨터를 두 대 쓰면 한쪽을 본점으로 두고 [직원과 채팅을 한곳에 모을 수](docs/guide.md#컴퓨터-두-대-함께-쓰기본점-연결) 있어요. 기본은 꺼짐이에요.
- 게임기 TV에서 게임을 고르면 통통 오락실 사이트(move-just-one.pages.dev)가 열려요.

## 설정과 빼기

내 설정은 `~/.tongtong-office/config.json`에 바꿀 칸만 적어요. [설정 목록](docs/guide.md#설정)을 보세요.

그만 쓰려면 아래를 실행하고 폴더를 지우세요. 기록까지 지우려면 `~/.tongtong-office`도 지우면 돼요.

```powershell
npm run remove
```

## 알아 두세요

- 개인이 취미로 만든 프로그램이에요. Anthropic이 만들거나 보증하는 공식 제품이 아니에요. Claude는 Anthropic의 상표예요.
- 질문과 고칠 점은 이슈에 남겨 주세요. 답이 늦을 수 있어요.

## 라이선스

코드는 [MIT](LICENSE)예요. 마음껏 쓰고 고치세요. 다만 「통통 오락실」과 「통통사무실」 이름, 통통 오락실 캐릭터와 게임은 여기에 들어가지 않아요. 책장의 옛 작품은 보호 기간이 끝난 글이고 출처는 [library.js](app/library.js)에 적었어요.
