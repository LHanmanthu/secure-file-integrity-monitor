import smtplib
from email.mime.text import MIMEText
import os
from dotenv import load_dotenv

load_dotenv()

def send_email(data):
    subject = data['subject']
    sender = data['from']
    recipients = data['to']
    html = data['html']

    msg = MIMEText(html, 'html')
    msg['Subject'] = subject
    msg['From'] = sender
    msg['To'] = ', '.join(recipients)

    server = smtplib.SMTP('smtp.gmail.com', 587)
    server.starttls()
    server.login(sender, os.getenv("EMAIL_PASS"))
    server.sendmail(sender, recipients, msg.as_string())
    server.quit()
