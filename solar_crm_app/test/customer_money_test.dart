import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:solar_crm_app/views/admin/customers/customer_money.dart';

void main() {
  test('Indian formatter preserves decimal typing and sends raw amounts', () {
    final formatter = IndianMoneyFormatter();
    final formatted = formatter.formatEditUpdate(
      TextEditingValue.empty,
      const TextEditingValue(
        text: '300000.50',
        selection: TextSelection.collapsed(offset: 9),
      ),
    );
    expect(formatted.text, '3,00,000.50');
    expect(moneyPayload(formatted.text), '300000.50');
    expect(moneyPayload('3,00,000.'), '300000');
    expect(indianMoney(-10000), '-₹10,000');
    expect(indianMoney(300000), '₹3,00,000');
    final invalid = formatter.formatEditUpdate(
      formatted,
      const TextEditingValue(text: '-100'),
    );
    expect(invalid.text, formatted.text);
  });

  testWidgets(
    'narrow screen shows signed net balance with explicit credit, due and settled labels',
    (tester) async {
      tester.view.physicalSize = const Size(360, 800);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final contract = TextEditingController(text: '3,00,000');
      final payment = TextEditingController(text: '2,60,000');
      final loan = TextEditingController(text: '50,000');
      final refund = TextEditingController();
      addTearDown(() {
        for (final c in [contract, payment, loan, refund]) {
          c.dispose();
        }
      });
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: OpeningMoneySummary(
              contract: contract,
              payment: payment,
              loan: loan,
              refund: refund,
            ),
          ),
        ),
      );
      expect(find.text('Net balance'), findsOneWidget);
      expect(find.text('-₹10,000'), findsOneWidget);
      expect(find.text('Refund payable to buyer'), findsOneWidget);
      refund.text = '10,000';
      await tester.pump();
      expect(find.text('Settled'), findsOneWidget);
      loan.text = '20,000';
      refund.text = '';
      await tester.pump();
      expect(find.text('₹20,000'), findsOneWidget);
      expect(find.text('Balance due'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );
}
