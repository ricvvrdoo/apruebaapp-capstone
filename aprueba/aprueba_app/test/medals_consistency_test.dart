// Inicio y la pestaña Medallas muestran el mismo saldo: Inicio lee las medallas de /me
// (meProvider) y Medallas de /me/medals (medalWalletProvider). Si una acción refresca solo la
// primera, Medallas queda con el saldo anterior (por ejemplo, 12 bronces en Inicio y 10 en Medallas).
import 'package:aprueba_app/data/models/models.dart';
import 'package:aprueba_app/data/repositories/medals_repository.dart';
import 'package:aprueba_app/data/repositories/practice_repository.dart';
import 'package:aprueba_app/providers/app_providers.dart';
import 'package:aprueba_app/providers/data_providers.dart';
import 'package:aprueba_app/providers/practice_session.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

class _FakeMedals implements MedalsRepository {
  int bronze = 10;
  int calls = 0;

  @override
  Future<MedalWalletState> wallet() async {
    calls++;
    return MedalWalletState(wallet: Medals(bronze: bronze));
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _FakePractice implements PracticeRepository {
  @override
  Future<({Question question, int quotaUsed, int quotaMax})> next({String? testId}) async {
    final q = Question(id: 'q1', testId: testId ?? 'm1', statement: 'x', options: const []);
    return (question: q, quotaUsed: 1, quotaMax: 10);
  }

  @override
  Future<AnswerResult> answer({
    required String questionId,
    required String selected,
    required int elapsedMs,
    String? sessionId,
  }) async =>
      AnswerResult(correct: true, correctAnswer: 'A', shortExplanation: 'x', medalTier: 'bronze', medalAmount: 1);

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  late _FakeMedals medals;
  late ProviderContainer c;

  setUp(() {
    medals = _FakeMedals();
    c = ProviderContainer(overrides: [
      medalsRepositoryProvider.overrideWithValue(medals),
      practiceRepositoryProvider.overrideWithValue(_FakePractice()),
    ]);
    addTearDown(c.dispose);
  });

  test('responder una pregunta refresca la billetera que lee la pestaña Medallas', () async {
    expect((await c.read(medalWalletProvider.future)).wallet.bronze, 10);
    expect(medals.calls, 1);

    final n = c.read(practiceSessionProvider.notifier);
    await n.start(testId: 'm1');
    n.select(0);
    medals.bronze = 11; // el servidor entregó una medalla de bronce
    await n.submit();

    expect((await c.read(medalWalletProvider.future)).wallet.bronze, 11);
    expect(medals.calls, 2);
  });

  test('sin refrescar, la billetera conserva el saldo leído (la caché existe)', () async {
    expect((await c.read(medalWalletProvider.future)).wallet.bronze, 10);
    medals.bronze = 11;
    expect((await c.read(medalWalletProvider.future)).wallet.bronze, 10);
    expect(medals.calls, 1);
  });

  test('al cambiar de sesión la billetera no conserva las medallas del alumno anterior', () async {
    expect((await c.read(medalWalletProvider.future)).wallet.bronze, 10);

    medals.bronze = 3; // otro alumno inicia sesión en el mismo teléfono
    c.read(isLoggedInProvider.notifier).state = true;

    expect((await c.read(medalWalletProvider.future)).wallet.bronze, 3);
    expect(medals.calls, 2);
  });
}
