# 공유 코스와 내 위치 (2026-09-17)

- 공유 목록·상세·지도는 Supabase `courses`를 읽는다. `USER_COURSES` 목업과 `publishedCourses` localStorage 읽기/쓰기는 제거했다. 기존 브라우저 데이터를 임의로 삭제하거나 공개 업로드하지 않는다.
- 지도에서 만든 코스를 저장한 뒤 ‘내가 담은 코스 → 커뮤니티에 공개하기’로 게시한다. 로그인 필요. `creator_id, source_key` 고유 제약으로 중복 게시를 막는다.
- 초기 편집팀 코스 2개를 마이그레이션으로 등록했다. 작성자는 ‘뚜벅포항 편집팀’으로 표시하고 좋아요는 실제 데이터만 집계한다.
- 외부 관광지 ID가 문자열이므로 경로와 장소 스냅샷은 `courses.payload`에 저장한다. 기존 `course_spots`/`course_segments` UUID 관계를 가짜 ID로 채우지 않는다. 사용자 게시물은 `creator_id`가 필수이며 null 작성자 코스는 관리 마이그레이션으로만 등록한다.
- 좋아요는 `course_likes`에 계정당 한 건씩 저장한다. RLS는 본인의 조회·추가·삭제만 허용하며, `course_like_counts`는 공개 코스의 총수만 반환한다. 댓글 UI는 제거했다.
- 지도 ‘내 위치 실시간 확인’은 권한 요청 후 `watchPosition`을 사용한다. 현재 위치, 정확도 범위와 갱신 시각을 표시하고 지도를 따라 이동한다. 위치는 DB에 전송하지 않는다. 중지·화면 이탈·백그라운드 전환 시 추적을 해제한다. 일시적 신호 장애는 대기 후 복구하고, 권한 거부 시 재시도 안내를 표시한다.
- 위치 기능은 HTTPS 또는 localhost에서 사용한다. 데스크톱 위치 정확도는 기기/네트워크에 따라 달라진다.

## 검증

```powershell
npm run lint
npm run build
npm run check:rls
npx supabase db query --linked --file supabase/tests/shared_courses.sql
```

`shared_courses.sql`은 임시 사용자·게시·좋아요를 한 트랜잭션에서 검사하고 전부 rollback한다. 실제 사용자 레코드는 수정하지 않는다.

기존 Windows 환경에서 기본 빌드 출력 정리 중 프로세스가 종료되는 경우, 새 출력 디렉터리를 지정해 빌드할 수 있다:

```powershell
npm run build -- --outDir .tools/build-check --emptyOutDir false
```

수동 확인: Google 로그인 → 지도에서 코스 제작·저장 → 공개 → 공유 목록·상세 → 좋아요 → 새로고침 → 좋아요 취소. 다른 브라우저에서 공개 코스와 집계가 보이는지 확인한다. 모바일에서는 위치 권한 허용·거부·이동·중지도 확인한다.
